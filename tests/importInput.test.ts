import { expect, test } from "vitest";
import { identifyPaper } from "../src/citations/paperId";
import { parseImportInput } from "../src/library/importInput";
import { mergeMeta } from "../src/library/meta";
import { paperKeyFor } from "../src/store/paperKey";

test("parseImportInput: arXiv ids and URLs, with or without a version", () => {
  for (const s of ["1706.03762", "arXiv:1706.03762v7", " https://arxiv.org/abs/1706.03762v7 ", "https://arxiv.org/pdf/1706.03762v7.pdf", "arxiv.org/html/1706.03762v7"]) {
    expect(parseImportInput(s)).toEqual({ arxiv: "1706.03762" });
  }
});

test("parseImportInput: old-style arXiv ids", () => {
  expect(parseImportInput("hep-th/9901001")).toEqual({ arxiv: "hep-th/9901001" });
  expect(parseImportInput("https://arxiv.org/abs/hep-th/9901001v2")).toEqual({ arxiv: "hep-th/9901001" });
  expect(parseImportInput("arXiv:math.GT/0309136")).toEqual({ arxiv: "math.GT/0309136" });
});

test("parseImportInput: DOIs, bare or as links, lower-cased", () => {
  for (const s of ["10.1145/3292500.3330701", "doi:10.1145/3292500.3330701", "https://doi.org/10.1145/3292500.3330701", "https://dx.doi.org/10.1145/3292500.3330701"]) {
    expect(parseImportInput(s)).toEqual({ doi: "10.1145/3292500.3330701" });
  }
  expect(parseImportInput("10.1016/S0140-6736(20)30183-5")).toEqual({ doi: "10.1016/s0140-6736(20)30183-5" });
  expect(parseImportInput("https://doi.org/10.48550/arXiv.1706.03762")).toEqual({ arxiv: "1706.03762" }); // arXiv's own DOI
});

test("parseImportInput: Semantic Scholar URLs", () => {
  const id = "204e3073870fae3d05bcbc2f6a8e263d9b72e776";
  expect(parseImportInput(`https://www.semanticscholar.org/paper/Attention-Is-All-You-Need-Vaswani/${id}`)).toEqual({ s2: id });
  expect(parseImportInput(`https://www.semanticscholar.org/paper/${id}`)).toEqual({ s2: id });
});

test("parseImportInput: anything else is null", () => {
  for (const s of ["", "hello", "1706", "https://example.com/paper.pdf", "10.1145"]) expect(parseImportInput(s)).toBeNull();
});

test("imported arXiv ids get the same paper key the reader computes from the PDF", () => {
  const key = (s: string) => paperKeyFor(parseImportInput(s) as { arxiv: string }, "x.pdf");
  expect(key("https://arxiv.org/pdf/1706.03762v7.pdf")).toBe(paperKeyFor(identifyPaper("1706.03762v7.pdf", ""), "1706.03762v7.pdf"));
  expect(key("hep-th/9901001v2")).toBe(paperKeyFor(identifyPaper("x.pdf", "arXiv:hep-th/9901001v2 [hep-th] 4 Jan 1999"), "x.pdf"));
});

test("mergeMeta: first non-empty value per field wins; authors from the first list that has any", () => {
  expect(mergeMeta({ title: "A", authors: [], year: 2017 }, null, { title: "B", authors: ["X"], venue: "NeurIPS", year: 2018 })).toEqual({ title: "A", authors: ["X"], year: 2017, venue: "NeurIPS" });
  expect(mergeMeta({ title: "", authors: [] }, { title: "B", authors: [] })).toEqual({ title: "B", authors: [] });
  expect(mergeMeta(null, null)).toBeNull();
});
