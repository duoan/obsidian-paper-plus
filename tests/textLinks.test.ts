import { expect, test } from "vitest";
import type { BibEntry, Bibliography } from "../src/citations/bibliography";
import { linkBoxes, planLinks } from "../src/citations/textLinks";

const entry = (e: Partial<BibEntry>): BibEntry => ({ page: 9, x: 58, top: 700, label: null, firstAuthor: [], years: [], soloAuthor: false, text: "", ...e });

test("numbered citations link to the entries the list has, as explicit destinations", () => {
  const bib: Bibliography = { style: "numeric", entries: [entry({ label: 10, page: 9, x: 54, top: 412.5 }), entry({ label: 20, page: 10, x: 309, top: 690 })] };
  const raw = "models [10, 20, 99] and x[10].";
  expect(planLinks(raw, bib).map((l) => [raw.slice(l.start, l.end), l.dest])).toEqual([
    ["10", [8, { name: "XYZ" }, 54, 412.5, null]],
    ["20", [9, { name: "XYZ" }, 309, 690, null]],
  ]);
});

test("author-year citations link once the list knows the author, skipping a word glued in front", () => {
  const bib: Bibliography = {
    style: "author-year",
    entries: [entry({ firstAuthor: ["abdelnabi"], years: ["2021"], page: 12, x: 61, top: 300 }), entry({ firstAuthor: ["gehring"], years: ["2016"] })],
  };
  const raw = "Finally, Abdelnabi & Fritz (2021) built on (Gehring et al., 2016; Other et al., 2016).";
  expect(planLinks(raw, bib).map((l) => [raw.slice(l.start, l.end), l.dest[0]])).toEqual([
    ["Abdelnabi & Fritz (2021", 11],
    ["Gehring et al., 2016", 8],
  ]);
});

test("boxes are fractions of the text layer; pieces on one line join, lines stay apart, empty rects go", () => {
  const frame = { left: 100, top: 50, width: 600, height: 800 };
  const rects = [
    { left: 160, top: 130, width: 30, height: 10 },
    { left: 190.5, top: 130.5, width: 40, height: 10 }, // the next span on the same line
    { left: 400, top: 130, width: 0, height: 10 }, // a <br>
    { left: 100, top: 142, width: 24, height: 10 }, // continues on the next line
  ];
  const boxes = linkBoxes(rects, frame).map((b) => [b.left, b.top, b.width, b.height].map((v) => +v.toFixed(4)));
  expect(boxes).toEqual([
    [0.1, 0.1, 0.1175, 0.0131],
    [0, 0.115, 0.04, 0.0125],
  ]);
});
