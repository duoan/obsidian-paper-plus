import { expect, test } from "vitest";
import { clampPage, parseSubpath } from "../src/reader/subpath";

test("parseSubpath reads page and annotation id", () => {
  expect(parseSubpath("#page=3")).toEqual({ page: 3 });
  expect(parseSubpath("#page=3&ann=k3j2")).toEqual({ page: 3, ann: "k3j2" });
});

test("parseSubpath ignores Obsidian's own selection params", () => {
  expect(parseSubpath("#page=12&selection=1,2,3,4&color=yellow")).toEqual({ page: 12 });
});

test("parseSubpath rejects malformed input", () => {
  expect(parseSubpath("#page=abc")).toEqual({});
  expect(parseSubpath("#page=")).toEqual({});
  expect(parseSubpath(undefined)).toEqual({});
  expect(parseSubpath("")).toEqual({});
  expect(parseSubpath("#Heading")).toEqual({});
});

test("clampPage keeps pages in range", () => {
  expect(clampPage(0, 10)).toBe(1);
  expect(clampPage(99, 10)).toBe(10);
  expect(clampPage(5, 10)).toBe(5);
});
