import { expect, test } from "vitest";
import { locateInPages } from "../src/reader/location";

const pages = [
  { top: 10, height: 1000 },
  { top: 1020, height: 1000 },
  { top: 2030, height: 1000 },
];

test("locateInPages finds the page under the viewport top and the offset within it", () => {
  expect(locateInPages(10, pages)).toEqual({ page: 1, yRatio: 0 });
  expect(locateInPages(1520, pages)).toEqual({ page: 2, yRatio: 0.5 });
  expect(locateInPages(2030 + 250, pages)).toEqual({ page: 3, yRatio: 0.25 });
});

test("locateInPages treats the gap between pages as the next page's top", () => {
  expect(locateInPages(1015, pages)).toEqual({ page: 2, yRatio: 0 });
});

test("locateInPages clamps above the first and below the last page", () => {
  expect(locateInPages(0, pages)).toEqual({ page: 1, yRatio: 0 });
  expect(locateInPages(99999, pages)).toEqual({ page: 3, yRatio: 1 });
  expect(locateInPages(0, [])).toEqual({ page: 1, yRatio: 0 });
});
