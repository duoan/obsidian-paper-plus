import { expect, test } from "vitest";
import { PDFJS_GLOBALS, takeGlobals, withGlobalRestored } from "../src/util/global";

test("restores existing value", () => {
  const g: Record<string, unknown> = { pdfjsLib: "obsidian" };
  const r = withGlobalRestored("pdfjsLib", () => { g.pdfjsLib = "ours"; return 1; }, g);
  expect(r).toBe(1);
  expect(g.pdfjsLib).toBe("obsidian");
});

test("deletes when absent before", () => {
  const g: Record<string, unknown> = {};
  withGlobalRestored("pdfjsLib", () => { g.pdfjsLib = "ours"; }, g);
  expect("pdfjsLib" in g).toBe(false);
});

test("restores even if load throws", () => {
  const g: Record<string, unknown> = { pdfjsLib: 1 };
  expect(() => withGlobalRestored("pdfjsLib", () => { g.pdfjsLib = 2; throw new Error("x"); }, g)).toThrow("x");
  expect(g.pdfjsLib).toBe(1);
});

test("bypasses and restores an accessor whose setter ignores writes", () => {
  // Obsidian's built-in viewer pins window.pdfjsLib as { get() { return lib }, set() {} }.
  const g: Record<string, unknown> = {};
  const theirs = { version: "5.3.34" };
  Object.defineProperty(g, "pdfjsLib", { get: () => theirs, set: () => {}, configurable: true, enumerable: true });
  let seen: unknown;
  withGlobalRestored("pdfjsLib", () => {
    g.pdfjsLib = "ours";
    seen = g.pdfjsLib;
  }, g);
  expect(seen).toBe("ours");
  expect(g.pdfjsLib).toBe(theirs);
  expect(typeof Object.getOwnPropertyDescriptor(g, "pdfjsLib")?.get).toBe("function");
});

test("restores several globals at once (pdf.js also writes pdfjsViewer and _pdfjsTestingUtils)", () => {
  const g: Record<string, unknown> = { pdfjsLib: "obsidian", pdfjsViewer: "obsidian-viewer" };
  withGlobalRestored(PDFJS_GLOBALS, () => {
    g.pdfjsLib = "ours";
    g.pdfjsViewer = "ours";
    g._pdfjsTestingUtils = {};
  }, g);
  expect(g).toEqual({ pdfjsLib: "obsidian", pdfjsViewer: "obsidian-viewer" });
});

test("takeGlobals clears the names now and returns what puts them back later (pdf.js evaluated by static imports in between)", () => {
  const g: Record<string, unknown> = {};
  const theirs = { version: "5.3.34" };
  Object.defineProperty(g, "pdfjsLib", { get: () => theirs, set: () => {}, configurable: true, enumerable: true });
  g.pdfjsViewer = "obsidian-viewer";
  const restore = takeGlobals(PDFJS_GLOBALS, g);
  expect("pdfjsLib" in g || "pdfjsViewer" in g).toBe(false);
  g.pdfjsLib = "ours";
  g.pdfjsViewer = "ours";
  g._pdfjsTestingUtils = {};
  expect(g.pdfjsLib).toBe("ours");
  restore();
  expect(g.pdfjsLib).toBe(theirs);
  expect(typeof Object.getOwnPropertyDescriptor(g, "pdfjsLib")?.get).toBe("function");
  expect(g.pdfjsViewer).toBe("obsidian-viewer");
  expect("_pdfjsTestingUtils" in g).toBe(false);
});
