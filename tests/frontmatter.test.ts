import { expect, test } from "vitest";
import { blockKey, frontmatterKey, paperNoteKey, wikilinkTarget } from "../src/library/frontmatter";

test("wikilinkTarget reads the path out of a frontmatter link", () => {
  expect(wikilinkTarget("[[Papers/pdf/x.pdf]]")).toBe("Papers/pdf/x.pdf");
  expect(wikilinkTarget("[[x.pdf|The paper]]")).toBe("x.pdf");
  expect(wikilinkTarget("[[x.pdf#page=2]]")).toBe("x.pdf");
  expect(wikilinkTarget("Papers/x.pdf")).toBe("Papers/x.pdf");
  expect(wikilinkTarget(3)).toBeNull();
});

test("frontmatterKey accepts strings and numbers", () => {
  expect(frontmatterKey("1706.03762")).toBe("1706.03762");
  expect(frontmatterKey(1706.03762)).toBe("1706.03762");
  expect(frontmatterKey("")).toBeNull();
});

test("paperNoteKey ignores Paper Plus data files, which also carry pp-key", () => {
  expect(paperNoteKey({ "pp-key": "1706.03762", title: "Attention" })).toBe("1706.03762");
  expect(paperNoteKey({ "pp-key": "1706.03762", "pp-data": "annotations" })).toBeNull();
  expect(paperNoteKey(undefined)).toBeNull();
});

test("blockKey: the block's own key line, else the note's pp-key from the render context or the metadata cache", () => {
  expect(blockKey("given", { "pp-key": "x" }, undefined)).toBe("given");
  expect(blockKey(null, { "pp-key": "x" }, undefined)).toBe("x");
  expect(blockKey(null, undefined, { "pp-key": "1706.03762" })).toBe("1706.03762"); // Live Preview: no context frontmatter
  expect(blockKey(null, undefined, { "pp-key": "k", "pp-data": "annotations" })).toBeNull();
  expect(blockKey(null, undefined, undefined)).toBeNull();
});
