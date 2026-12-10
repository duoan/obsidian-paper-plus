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

test("an entry never runs past 6 lines", () => {
  const it = (str: string, y: number) => ({ str, x: 72, y, w: 100, h: 10 });
  const items = Array.from({ length: 9 }, (_, i) => it(`line${i + 1}`, 700 - i * 12));
  expect(extractEntry(items, 72, 708, 612)).toBe("line1 line2 line3 line4 line5 line6");
});
