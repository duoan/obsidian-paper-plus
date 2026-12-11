import { expect, test } from "vitest";
import { matchCitation, parseBibliography, type BibEntry } from "../src/citations/bibliography";
import type { RefRegion } from "../src/citations/detect";
import type { TextItemLite } from "../src/citations/types";

const it = (str: string, x: number, y: number, w = str.length * 4.4, h = 9): TextItemLite => ({ str, x, y, w, h });
const header = it("Fictional Paper Title Here", 212, 739, 190);

/** ICML style: two columns, hanging indent, list starting under the heading in the right column of page 1. */
const icml: TextItemLite[][] = [
  [
    header,
    it("Body text in the left column that mentions", 61, 700),
    it("(Abbott & Brook, 2016) and more words here.", 61, 688),
    it("Right column body text before the list.", 307, 260),
    it("References", 307, 223, 45, 11),
    it("Abbott, Lena and Brook, Owen. A fictional study of", 307, 208),
    it("layer norms. arXiv preprint arXiv:1607.06450, 2016.", 317, 196),
    it("Carver, Mia, Dunn, Ivo, and Ellis, Pam. Another", 307, 180),
    it("made-up paper. In Proc. of ICML, 2015a.", 317, 168),
    it("9", 303, 40, 5),
  ],
  [
    header,
    it("Carver, Mia and Dunn, Ivo. A third paper. In Proc.", 61, 717),
    it("of NeurIPS, 2015b.", 70, 705),
    it("van den Berg, Ada, Fox, Liam, and Gray, Noor. Fourth", 61, 689),
    it("paper title. arXiv, 2017.", 70, 677),
    it("N´", 307, 717, 8),
    it("ev´", 315, 717, 12),
    it("eol, Aur´", 327, 717, 33),
    it("elie. Fifth paper with accents, 2014.", 360, 717),
    it("Hale, Sam. Sixth paper that continues onto a", 307, 701),
    it("second line, 2016.", 317, 689),
    it("10", 303, 40, 8),
  ],
];
const icmlRegion: RefRegion = { start: { page: 1, y: 223, x: 307 }, end: null };

const at = (e: BibEntry) => [e.page, e.x, e.top];

test("author-year list with hanging indents, across columns and pages, without headers or page numbers", () => {
  const bib = parseBibliography(icml, icmlRegion, [612, 612])!;
  expect(bib.style).toBe("author-year");
  expect(bib.entries.map((e) => e.firstAuthor)).toEqual([["abbott"], ["carver"], ["carver"], ["van", "den", "berg"], ["neveol"], ["hale"]]);
  expect(bib.entries.map((e) => e.years)).toEqual([["2016"], ["2015a"], ["2015b"], ["2017"], ["2014"], ["2016"]]);
  expect(bib.entries.map(at)).toEqual([
    [1, 307, 208 + 6.75],
    [1, 307, 180 + 6.75],
    [2, 61, 717 + 6.75],
    [2, 61, 689 + 6.75],
    [2, 307, 717 + 6.75],
    [2, 307, 701 + 6.75],
  ]);
  expect(bib.entries[5]!.text).toBe("Hale, Sam. Sixth paper that continues onto a second line, 2016.");
  expect(bib.entries.every((e) => e.label === null)).toBe(true);
});

test("an author-year citation finds its entry by first author and year, letter included", () => {
  const bib = parseBibliography(icml, icmlRegion, [612, 612])!;
  const find = (name: string, year: string, second?: string) =>
    matchCitation(bib, second ? { name, year, second, authors: 2 } : { name, year, authors: 1 })?.text.slice(0, 20) ?? null;
  expect(find("abbott", "2016", "brook")).toBe("Abbott, Lena and Bro");
  expect(find("carver", "2015a")).toBe("Carver, Mia, Dunn, I");
  expect(find("carver", "2015b")).toBe("Carver, Mia and Dunn");
  expect(find("berg", "2017")).toBe("van den Berg, Ada, F");
  expect(find("neveol", "2014")).toBe("N´ev´eol, Aur´elie. ");
  expect(find("carver", "2016")).toBeNull();
  expect(find("dunn", "2015a")).toBeNull();
  expect(matchCitation(bib, { label: 1 })).toBeNull();
});

/** Segment Anything style: [n] labels at the column edge, the text indented after them. */
const numbered: TextItemLite[][] = [
  [
    it("Watermark line repeated on every page of this paper.", 149, 782, 314),
    it("End of the body text in the left column.", 50, 730),
    it("References", 50, 710, 45, 11),
    it("[9]", 62, 694, 8),
    it("Edward Adelson. On seeing stuff: the perception", 72, 694),
    it("of materials by humans. 2001.", 72, 683),
    it("[10]", 58, 666, 11),
    it("Bo Alexe and Tom Ferrari. What is an object?", 72, 666),
    it("In CVPR, 2010.", 72, 655),
    it("[11]", 58, 638, 11),
    it("Ann Brown. A third numbered entry. 2020.", 72, 638),
    it("[12]", 313, 694, 14),
    it("Cy Dee. Fourth entry in the right column.", 331, 694),
    it("2021.", 331, 683),
    it("[13]", 313, 666, 14),
    it("Eve Fay. Fifth entry. 2022.", 331, 666),
  ],
];

test("numbered list: an entry per [n] label (labels right-aligned), in reading order", () => {
  const bib = parseBibliography(numbered, { start: { page: 1, y: 710, x: 50 }, end: null }, [612])!;
  expect(bib.style).toBe("numeric");
  expect(bib.entries.map((e) => [e.label, e.x, e.top])).toEqual([
    [9, 62, 694 + 6.75],
    [10, 58, 666 + 6.75],
    [11, 58, 638 + 6.75],
    [12, 313, 694 + 6.75],
    [13, 313, 666 + 6.75],
  ]);
  expect(bib.entries[1]!.text).toBe("[10] Bo Alexe and Tom Ferrari. What is an object? In CVPR, 2010.");
  expect(matchCitation(bib, { label: 12 })?.text).toBe("[12] Cy Dee. Fourth entry in the right column. 2021.");
  expect(matchCitation(bib, { label: 99 })).toBeNull();
  expect(matchCitation(bib, { name: "dee", year: "2021", authors: 1 })).toBeNull();
});

/** NeurIPS plainnat style: one column, no indent, entries set apart by a little extra space. */
const block: TextItemLite[][] = [
  [
    it("References", 108, 500, 50, 11),
    it("Alice Ng and Bob Ode. A block style entry that runs", 108, 485, 400),
    it("over two lines in this list. In NeurIPS, 2019.", 108, 474, 400),
    it("Cara Pim. Second entry, which is cut by the page break", 108, 455, 400),
    it("and continues", 108, 444, 60),
  ],
  [
    it("on the next page. In ICLR, 2020.", 108, 720, 400),
    it("Yann N. Dauphin, Dan Quo. Third entry. 2021.", 108, 701, 400),
    it("Appendix A. Proofs", 108, 650, 400, 12),
    it("Text of the appendix, 2018, cited as Smith, 2018.", 108, 630, 400),
  ],
];

test("one column with entries set apart by space; an entry runs over a page break; the list ends at its end", () => {
  const region: RefRegion = { start: { page: 1, y: 500, x: 108 }, end: { page: 2, y: 650, x: 108 } };
  const bib = parseBibliography(block, region, [612, 612])!;
  expect(bib.entries.map((e) => e.text)).toEqual([
    "Alice Ng and Bob Ode. A block style entry that runs over two lines in this list. In NeurIPS, 2019.",
    "Cara Pim. Second entry, which is cut by the page break and continues on the next page. In ICLR, 2020.",
    "Yann N. Dauphin, Dan Quo. Third entry. 2021.",
  ]);
  expect(bib.entries.map((e) => e.firstAuthor)).toEqual([["alice", "ng"], ["cara", "pim"], ["yann", "dauphin"]]);
  expect(matchCitation(bib, { name: "ng", year: "2019", authors: 2 })?.page).toBe(1);
  expect(matchCitation(bib, { name: "dauphin", year: "2021", authors: 2 })?.page).toBe(2);
});

test("no list when the region holds no entries", () => {
  expect(parseBibliography([[it("References", 108, 500)]], { start: { page: 1, y: 500, x: 108 }, end: null }, [612])).toBeNull();
});

test("years skip arXiv ids and DOIs that look like years", () => {
  const pages = [
    [
      it("References", 108, 500, 50, 11),
      it("Tom Brown. Language models are few-shot learners.", 108, 485, 400),
      it("arXiv:2005.14165, 2020.", 118, 474, 300),
      it("Ann Lee. A paper. doi:10.1000/2019.5, 2021.", 108, 463, 400),
    ],
  ];
  const bib = parseBibliography(pages, { start: { page: 1, y: 500, x: 108 }, end: null }, [612])!;
  expect(bib.entries.map((e) => e.years)).toEqual([["2020"], ["2021"]]);
});

test("a line that recurs on other pages is dropped only at a page's top or bottom (a year alone on a line stays)", () => {
  const pages = [
    [
      it("Running Title", 200, 740, 100),
      it("References", 108, 700, 50, 11),
      it("Smith, Ann. A paper whose year falls on a line", 108, 685, 400),
      it("2016.", 118, 674, 22),
      it("Jones, Bo. Another paper, the year again below,", 108, 663, 400),
      it("2018.", 118, 652, 22),
      it("1", 300, 40, 5),
    ],
    [
      it("Running Title", 200, 740, 100),
      it("Lee, Cy. A third paper, with its year below,", 108, 700, 400),
      it("2016.", 118, 689, 22),
      it("2", 300, 40, 5),
    ],
  ];
  const bib = parseBibliography(pages, { start: { page: 1, y: 700, x: 108 }, end: null }, [612, 612])!;
  expect(bib.entries.map((e) => e.text)).toEqual([
    "Smith, Ann. A paper whose year falls on a line 2016.",
    "Jones, Bo. Another paper, the year again below, 2018.",
    "Lee, Cy. A third paper, with its year below, 2016.",
  ]);
});

test("text that isn't a reference names no author; one author or several settles a tie", () => {
  const pages = [
    [
      it("References", 108, 700, 50, 11),
      it("Graves, Alex. Generating sequences with recurrent networks. 2013.", 108, 685, 400),
      it("Graves, Alex, Mohamed, Abdel-rahman, and Hinton, Geoffrey. Speech", 108, 665, 400),
      it("recognition with deep recurrent neural networks. In ICASSP, 2013.", 118, 654, 400),
      it("idx prompt real completion no watermark (NW) watermarked", 108, 630, 400),
      it("the habit that earned him the nickname, 1905 or so", 108, 610, 400),
    ],
  ];
  const bib = parseBibliography(pages, { start: { page: 1, y: 700, x: 108 }, end: null }, [612])!;
  expect(bib.entries.map((e) => e.firstAuthor)).toEqual([["graves"], ["graves"], [], []]);
  expect(matchCitation(bib, { name: "graves", year: "2013", authors: 1 })?.text).toMatch(/^Graves, Alex\. Generating/);
  expect(matchCitation(bib, { name: "graves", year: "2013", authors: 3 })?.text).toMatch(/^Graves, Alex, Mohamed/);
  expect(matchCitation(bib, { name: "the", year: "1905", authors: 1 })).toBeNull();
});
