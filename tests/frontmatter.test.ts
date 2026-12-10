import { expect, test } from "vitest";
import { blockKey, frontmatterKey, paperIds, paperNoteKey, wikilinkTarget } from "../src/library/frontmatter";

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

test("paperIds: arxiv/doi from frontmatter, else an arXiv-shaped pp-key (minimal notes)", () => {
  expect(paperIds({ "pp-key": "1706.03762", arxiv: "1706.03762", doi: "10.48550/arxiv.1706.03762" })).toEqual({ arxiv: "1706.03762", doi: "10.48550/arxiv.1706.03762" });
  expect(paperIds({ "pp-key": "1706.03762" })).toEqual({ arxiv: "1706.03762" });
  expect(paperIds({ "pp-key": "doi-10.1162-neco.1997.9.8.1735", doi: "10.1162/neco.1997.9.8.1735" })).toEqual({ doi: "10.1162/neco.1997.9.8.1735" });
  expect(paperIds({ "pp-key": "my-notes" })).toEqual({});
  expect(paperIds({ "pp-key": "x", arxiv: 2005.1416 })).toEqual({ arxiv: "2005.1416" });
  expect(paperIds(undefined)).toEqual({});
});
