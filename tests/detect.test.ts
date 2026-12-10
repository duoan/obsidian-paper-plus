import { expect, test } from "vitest";
import { findReferencesHeading, isCitationDestName, isInReferences } from "../src/citations/detect";
import { toItems } from "../src/citations/types";

test("isCitationDestName accepts natbib/hyperref citation names only", () => {
  expect(isCitationDestName("cite.vaswani2017attention")).toBe(true);
  expect(isCitationDestName("cite.0@vaswani2017")).toBe(true);
  expect(isCitationDestName("bib.bib12")).toBe(true);
  expect(isCitationDestName("figure.caption.3")).toBe(false);
  expect(isCitationDestName("section.4")).toBe(false);
  expect(isCitationDestName("equation.2.1")).toBe(false);
});

test("isInReferences: after the heading counts, before it doesn't", () => {
  expect(isInReferences({ page: 12, y: 300 }, { page: 11, y: 200 })).toBe(true);
  expect(isInReferences({ page: 11, y: 100 }, { page: 11, y: 200 })).toBe(true); // below heading
  expect(isInReferences({ page: 11, y: 500 }, { page: 11, y: 200 })).toBe(false); // above heading
  expect(isInReferences({ page: 10, y: 100 }, { page: 11, y: 200 })).toBe(false);
  expect(isInReferences({ page: 3, y: 0 }, null)).toBe(false);
});

test("findReferencesHeading finds the last References/Bibliography line, even split into items", () => {
  const it = (str: string, x: number, y: number) => ({ str, x, y, w: str.length * 5, h: 10 });
  const pages = [
    [it("Related work cites many references", 72, 700)],
    [it("7", 72, 720), it("References", 84, 720), it("[1] A paper.", 72, 700)],
    [it("Appendix", 72, 720)],
  ];
  expect(findReferencesHeading(pages)).toEqual({ page: 2, y: 720 });
  expect(findReferencesHeading([[it("BIBLIOGRAPHY", 72, 500)]])).toEqual({ page: 1, y: 500 });
  expect(findReferencesHeading([[it("No heading here", 72, 500)]])).toBeNull();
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
