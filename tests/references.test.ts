import { expect, test } from "vitest";
import type { S2Paper } from "../src/citations/s2";
import { makePaperIndex, referenceLine, referenceLines, relinkNote, relinkReferences } from "../src/library/references";
import { sanitizeTitle } from "../src/library/sanitize";

const index = makePaperIndex([
  { name: "Attention is All you Need", key: "1706.03762", arxiv: "1706.03762" },
  { name: "Long Short-Term Memory", key: "doi-10.1162-neco.1997.9.8.1735", doi: "10.1162/NECO.1997.9.8.1735" },
  { name: "1409.0473", key: "1409.0473" }, // a minimal note: only its pp-key says which paper it is
]);

test("makePaperIndex finds notes by arXiv id, DOI (any case), or the pp-key those ids give", () => {
  expect(index.noteFor({ arxiv: "1706.03762" })).toBe("Attention is All you Need");
  expect(index.noteFor({ doi: "10.1162/neco.1997.9.8.1735" })).toBe("Long Short-Term Memory");
  expect(index.noteFor({ arxiv: "1409.0473", doi: "10.48550/arxiv.1409.0473" })).toBe("1409.0473");
  expect(index.noteFor({ arxiv: "2005.14165" })).toBeNull();
  expect(index.noteFor({})).toBeNull();
});

test("referenceLine: papers in the vault link to their note", () => {
  expect(referenceLine({ title: "Attention Is All You Need", authors: [], year: 2017, arxiv: "1706.03762" }, index)).toBe("- [[Attention is All you Need]] (2017)");
  expect(referenceLine({ title: "LSTM", authors: [], doi: "10.1162/neco.1997.9.8.1735" }, index)).toBe("- [[Long Short-Term Memory]]");
});

test("referenceLine: other papers get an unresolved [[title]] link plus their arXiv or DOI link", () => {
  expect(referenceLine({ title: "Language Models are Few-Shot Learners", authors: [], year: 2020, arxiv: "2005.14165", doi: "10.48550/arXiv.2005.14165" }, index)).toBe(
    "- [[Language Models are Few-Shot Learners]] (2020) · [arXiv](https://arxiv.org/abs/2005.14165)",
  );
  expect(referenceLine({ title: "The Lancet paper", authors: [], year: 2020, doi: "10.1016/S0140-6736(20)30183-5" }, index)).toBe(
    "- [[The Lancet paper]] (2020) · [DOI](https://doi.org/10.1016/S0140-6736%2820%2930183-5)",
  );
  expect(referenceLine({ title: "No ids at all", authors: [] }, index)).toBe("- [[No ids at all]]");
});

test("referenceLine link text is exactly the note name the paper would get on import", () => {
  const titles = [
    "BERT: Pre-training of Deep Bidirectional Transformers",
    "Input/Output: a [survey] of #methods | part ^2",
    "Sorting in $\\mathcal{O}(n \\log n)$ time",
    'The "unreasonable" effectiveness of *data*',
    `A ${"very ".repeat(60)}long title`,
    "深度学习：综述",
  ];
  for (const title of titles) {
    const line = referenceLine({ title, authors: [] }, index);
    expect(line).toBe(`- [[${sanitizeTitle(title)}]]`);
  }
});

test("referenceLines: one line per paper, in S2's order, duplicates (same id or title) dropped", () => {
  const refs: S2Paper[] = [
    { title: "B paper", authors: [], arxiv: "2001.00001" },
    { title: "A paper", authors: [], doi: "10.1/a" },
    { title: "B paper (v2)", authors: [], arxiv: "2001.00001" },
    { title: "A Paper", authors: [] },
    { title: "C paper", authors: [], doi: "10.1/A" },
  ];
  expect(referenceLines(refs, index)).toBe(["- [[B paper]] · [arXiv](https://arxiv.org/abs/2001.00001)", "- [[A paper]] · [DOI](https://doi.org/10.1/a)"].join("\n"));
  expect(referenceLines([], index)).toBe("");
});

const block = [
  "- [[Attention is All you Need]] (2017)",
  "- [[Language Models are Few Shot Learners]] (2020) · [arXiv](https://arxiv.org/abs/2005.14165)",
  "- [[Language Models are Few Shot Learners v2]] (2020) · [arXiv](https://arxiv.org/abs/2005.141650)",
  "- [[Some DOI paper]] · [DOI](https://doi.org/10.1/ABC)",
].join("\n");

test("relinkReferences points the lines carrying the paper's id at its note; other lines stay byte-identical", () => {
  const out = relinkReferences(block, { arxiv: "2005.14165" }, "Language Models are Few-Shot Learners");
  expect(out).toBe(block.replace("[[Language Models are Few Shot Learners]] (2020)", "[[Language Models are Few-Shot Learners]] (2020)"));
  expect(relinkReferences(block, { doi: "10.1/abc" }, "DOI paper")).toBe(block.replace("[[Some DOI paper]]", "[[DOI paper]]"));
});

test("relinkReferences returns null when nothing needs to change", () => {
  expect(relinkReferences(block, { arxiv: "1706.03762" }, "Attention")).toBeNull(); // no arXiv link on that line
  expect(relinkReferences(block, { arxiv: "2005.14165" }, "Language Models are Few Shot Learners")).toBeNull();
  expect(relinkReferences(block, {}, "X")).toBeNull();
});

test("relinkNote rewrites only the references block of a note", () => {
  const note = `---\npp-key: x\n---\nI cite [[Language Models are Few Shot Learners]] myself.\n\n## References\n\n%% pp:begin references %%\n${block}\n%% pp:end %%\n`;
  const out = relinkNote(note, { arxiv: "2005.14165" }, "GPT-3");
  expect(out).toBe(note.replace("- [[Language Models are Few Shot Learners]] (2020)", "- [[GPT-3]] (2020)"));
  expect(relinkNote(note, { arxiv: "9999.99999" }, "GPT-3")).toBeNull();
  expect(relinkNote("no block here", { arxiv: "2005.14165" }, "GPT-3")).toBeNull();
});

test("entryFor: the note entry for a paper by any id it shares, so an import finds a note made under another key", () => {
  const index = makePaperIndex([
    { name: "Long Short-Term Memory", key: "doi-10.1162-neco.1997.9.8.1735", doi: "10.1162/neco.1997.9.8.1735", path: "Papers/Long Short-Term Memory.md" },
    { name: "Attention", key: "1706.03762", arxiv: "1706.03762", path: "Papers/Attention.md" },
  ]);
  expect(index.entryFor({ doi: "10.1162/NECO.1997.9.8.1735", arxiv: "9999.00001" })?.key).toBe("doi-10.1162-neco.1997.9.8.1735");
  expect(index.entryFor({ arxiv: "1706.03762", doi: "10.48550/arxiv.1706.03762" })?.path).toBe("Papers/Attention.md");
  expect(index.entryFor({ arxiv: "2401.04088" })).toBeNull();
  expect(index.entryFor({})).toBeNull();
});
