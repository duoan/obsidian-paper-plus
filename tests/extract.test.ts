import { expect, test } from "vitest";
import { extractEntry } from "../src/citations/extract";
import type { TextItemLite } from "../src/citations/types";
import numbered from "./fixtures/refs-numbered.json";
import hanging from "./fixtures/refs-hanging.json";
import twocolumn from "./fixtures/refs-twocolumn.json";

interface Fixture {
  items: TextItemLite[];
  pageWidth: number;
  target: { left: number; top: number };
  expected: string;
}

const run = (f: Fixture, target = f.target) => extractEntry(f.items, target.left, target.top, f.pageWidth);

test("numbered entry spanning 3 lines, de-hyphenated, stops at the next number", () => {
  expect(run(numbered)).toBe(numbered.expected);
});

test("hanging-indent entry stops at the next unindented line", () => {
  expect(run(hanging)).toBe(hanging.expected);
});

test("two-column entry takes only its own column", () => {
  const right = run(twocolumn);
  expect(right).toBe(twocolumn.expected);
  expect(right).not.toContain("Kingma");
  expect(run(twocolumn, twocolumn.leftTarget)).toBe(twocolumn.leftExpected);
});

test("a large vertical gap ends the entry", () => {
  const it = (str: string, x: number, y: number) => ({ str, x, y, w: str.length * 5, h: 10 });
  const items = [it("Smith, J. A short title for testing gaps.", 72, 700), it("Unrelated footer text", 72, 600)];
  expect(extractEntry(items, 72, 708, 612)).toBe("Smith, J. A short title for testing gaps.");
});

test("an entry never runs past 14 lines", () => {
  const it = (str: string, y: number) => ({ str, x: 72, y, w: 100, h: 10 });
  const items = Array.from({ length: 18 }, (_, i) => it(`line${i + 1}`, 700 - i * 12));
  expect(extractEntry(items, 72, 708, 612)).toBe(Array.from({ length: 14 }, (_, i) => `line${i + 1}`).join(" "));
});

const item = (str: string, x: number, y: number, w = str.length * 4.5) => ({ str, x, y, w, h: 10 });

test("a single-column page with runs starting right of the middle is not two columns", () => {
  const items = [
    item("[3] K. He, X. Zhang, S. Ren, and J. Sun. Deep residual learning for image", 72, 700, 470),
    item("recognition. In", 72, 688, 60),
    item("Proceedings of the IEEE Conference on CVPR", 134, 688, 192),
    item(", pages 770–778, 2016. doi: 10.1109/CVPR.2016.90.", 326, 688, 200),
    item("[4] Next entry.", 72, 676, 60),
  ];
  const entry = extractEntry(items, 72, 708, 612);
  expect(entry).toBe("[3] K. He, X. Zhang, S. Ren, and J. Sun. Deep residual learning for image recognition. In Proceedings of the IEEE Conference on CVPR, pages 770–778, 2016. doi: 10.1109/CVPR.2016.90.");
});

test("a continuation line starting with the year doesn't end an author-year entry", () => {
  const items = [
    item("Tom B. Brown, Benjamin Mann, Nick Ryder, Melanie Subbiah, and Jared Kaplan.", 72, 700, 400),
    item("2020. Language models are few-shot learners. In NeurIPS.", 82, 688, 300),
    item("Jacob Devlin, Ming-Wei Chang, Kenton Lee, and Kristina Toutanova. 2019.", 72, 670, 400),
  ];
  expect(extractEntry(items, 72, 708, 612)).toBe(
    "Tom B. Brown, Benjamin Mann, Nick Ryder, Melanie Subbiah, and Jared Kaplan. 2020. Language models are few-shot learners. In NeurIPS.",
  );
});

test("a numbered marker only starts a new entry at the label column", () => {
  const items = [
    item("12. A. Author. A title that wraps onto", 72, 700, 300),
    item("12. more words of the same title. 2019.", 90, 688, 300),
    item("13. B. Author. Next.", 72, 676, 200),
  ];
  expect(extractEntry(items, 72, 708, 612)).toBe("12. A. Author. A title that wraps onto 12. more words of the same title. 2019.");
});

test("a URL or DOI broken after a slash is joined without a space", () => {
  const items = [
    item("[7] A. Author. A title. In ACL, 2019. https://doi.org/10.18653/v1/", 72, 700, 400),
    item("N19-1423. Also see https://github.com/some-", 90, 688, 300),
    item("org/repo.", 90, 676, 60),
  ];
  expect(extractEntry(items, 72, 708, 612)).toBe("[7] A. Author. A title. In ACL, 2019. https://doi.org/10.18653/v1/N19-1423. Also see https://github.com/some-org/repo.");
});
