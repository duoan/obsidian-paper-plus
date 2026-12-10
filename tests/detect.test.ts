import { expect, test } from "vitest";
import { classifyNamedDest, destNames, findReferencesRegion, isCitationDestName, isInReferencesRegion } from "../src/citations/detect";
import { toItems, type TextItemLite } from "../src/citations/types";

const it = (str: string, x: number, y: number, h = 9): TextItemLite => ({ str, x, y, w: str.length * h * 0.5, h });

test("isCitationDestName accepts natbib/hyperref citation names only", () => {
  expect(isCitationDestName("cite.vaswani2017attention")).toBe(true);
  expect(isCitationDestName("cite.0@vaswani2017")).toBe(true);
  expect(isCitationDestName("bib.bib12")).toBe(true);
  expect(isCitationDestName("figure.caption.3")).toBe(false);
  expect(isCitationDestName("section.4")).toBe(false);
  expect(isCitationDestName("equation.2.1")).toBe(false);
});

test("classifyNamedDest: hyperref names decide without looking at the page", () => {
  expect(classifyNamedDest("cite.he2016deep", false)).toBe("citation");
  for (const name of ["appendix.A", "section.B.2", "subsection.3.2", "figure.caption.9", "table.caption.7", "equation.C.3", "Hfootnote.4", "Item.12", "page.14", "section*.5", "algorithm.1", "theorem.2", "ALC@unique.3"]) {
    expect(classifyNamedDest(name, false), name).toBe("other");
  }
  // In a document that names its citations cite.*, any other name is not a citation.
  expect(classifyNamedDest("mysterious.target", true)).toBe("other");
  // Without hyperref names (e.g. publisher PDFs with "bib12"/"CR5"), only the position can tell.
  expect(classifyNamedDest("CR5", false)).toBe("unknown");
});

/** A paper whose references (9 pt) are followed by an appendix (12 pt headings, 10 pt text). */
function appendixAfterRefs(): TextItemLite[][] {
  const refs = (n: number, top: number) => Array.from({ length: n }, (_, i) => it(`[${i + 1}] Author ${i}. A survey of things ${i}. In Proc. of Something, 2020.`, 72, top - i * 11));
  return [
    [it("1 Introduction", 72, 720, 12), it("Text citing [1] and Appendix A.", 72, 700, 10)],
    [it("References", 72, 720, 12), ...refs(20, 700)],
    [...refs(10, 720), it("A Proofs of the main results", 72, 560, 12), it("Here we prove Theorem 1.", 72, 540, 10)],
    [it("B Additional experiments", 72, 720, 12), it("Table 5 shows more results.", 72, 700, 10)],
  ];
}

test("findReferencesRegion ends the references at the first appendix heading", () => {
  const region = findReferencesRegion(appendixAfterRefs());
  expect(region?.start).toMatchObject({ page: 2, y: 720 });
  expect(region?.end).toMatchObject({ page: 3, y: 560 });
});

test("reference lines starting with 'A ...' or a number don't end the region", () => {
  const pages = [
    [it("References", 72, 720, 12), it("[1] B. Author. 2019.", 72, 700), it("A survey of deep learning methods for things.", 84, 689), it("2019. Language models are few-shot learners.", 84, 678)],
  ];
  expect(findReferencesRegion(pages)?.end).toBeNull();
});

test("keyword headings end the region even at the references' font size", () => {
  const pages = [[it("References", 72, 720, 12), it("[1] B. Author. Title. 2019.", 72, 700), it("[2] C. Author. Title. 2020.", 72, 689), it("Appendix", 72, 660)]];
  expect(findReferencesRegion(pages)?.end).toMatchObject({ page: 1, y: 660 });
  const checklist = [[it("References", 72, 720, 12), it("[1] B. Author. Title. 2019.", 72, 700), it("NeurIPS Paper Checklist", 72, 600, 12)]];
  expect(findReferencesRegion(checklist)?.end).toMatchObject({ page: 1, y: 600 });
});

test("a two-column References heading merged with the other column's text is still found", () => {
  const pages = [[it("Conclusion text in the left column.", 72, 720, 10), it("References", 72, 400, 12), it("[7] X. Author. Some right-column entry.", 320, 400), it("[1] Y. Author. Left entry.", 72, 380)]];
  expect(findReferencesRegion(pages)?.start).toMatchObject({ page: 1, y: 400, x: 72 });
  expect(findReferencesHeadingless()).toBeNull();
});

function findReferencesHeadingless() {
  return findReferencesRegion([[it("No heading here", 72, 500)]]);
}

test("isInReferencesRegion: between the heading and the appendix only", () => {
  const region = findReferencesRegion(appendixAfterRefs())!;
  const at = (page: number, y: number, x: number | null = 72) => isInReferencesRegion({ page, y, x }, region, 612);
  expect(at(1, 700)).toBe(false); // body
  expect(at(2, 730)).toBe(false); // above the heading
  expect(at(2, 700)).toBe(true);
  expect(at(3, 600)).toBe(true); // last entries, above the appendix heading
  expect(at(3, 540)).toBe(false); // appendix text
  expect(at(4, 700)).toBe(false); // later appendix page
  expect(isInReferencesRegion({ page: 3, y: 0, x: null }, null, 612)).toBe(false);
});

test("isInReferencesRegion: on a two-column page the right column comes after the left", () => {
  const region = { start: { page: 5, y: 300, x: 72 }, end: null };
  expect(isInReferencesRegion({ page: 5, y: 700, x: 320 }, region, 612)).toBe(true); // top of the right column
  expect(isInReferencesRegion({ page: 5, y: 700, x: 72 }, region, 612)).toBe(false); // top of the left column
  expect(isInReferencesRegion({ page: 5, y: 700, x: null }, region, 612)).toBe(false); // unknown column: by height
});

test("toItems keeps text items with their position and size", () => {
  expect(
    toItems({
      items: [
        { str: "Hello", transform: [10, 0, 0, 10, 72, 700], width: 25, height: 10 },
        { str: "x", transform: [9, 0, 0, 9, 80, 650], width: 5, height: 0 },
      ],
    }),
  ).toEqual([
    { str: "Hello", x: 72, y: 700, w: 25, h: 10 },
    { str: "x", x: 80, y: 650, w: 5, h: 9 },
  ]);
});

test("destNames reads pdf.js 6 destination Maps (and plain objects from older builds)", () => {
  expect(destNames(new Map([["cite.a", []], ["section.1", []]]))).toEqual(["cite.a", "section.1"]);
  expect(destNames({ "cite.b": [] })).toEqual(["cite.b"]);
  expect(destNames(null)).toEqual([]);
});

test("an unnumbered heading set larger than the references ends them; repeated running headers don't", () => {
  const refs = (top: number) => Array.from({ length: 12 }, (_, i) => it(`[${i + 1}] Author ${i}. Title of the paper ${i}. In Proc., 2017.`, 108, top - i * 12, 10));
  const pages = [
    [it("References", 108, 720, 12), ...refs(700)],
    [it("Published as a conference paper", 200, 770, 12), ...refs(720)],
    [it("Published as a conference paper", 200, 770, 12), ...refs(720), it("Attention Visualizations", 108, 500, 12), it("Figure 3: An example.", 108, 300, 10)],
  ];
  expect(findReferencesRegion(pages)?.end).toMatchObject({ page: 3, y: 500 });
});

test("a heading merged into one line with larger figure labels still ends the references", () => {
  const refs = Array.from({ length: 12 }, (_, i) => it(`[${i + 1}] Author ${i}. Title of the paper ${i}. In Proc., 2017.`, 108, 700 - i * 12, 10));
  const pages = [[it("References", 108, 720, 12), ...refs], [it("Attention Visualizations", 108, 710, 12), it("Input-Input Layer5", 300, 715, 16.3)]];
  expect(findReferencesRegion(pages)?.end).toMatchObject({ page: 2, y: 710, x: 108 });
});
