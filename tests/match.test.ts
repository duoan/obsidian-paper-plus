import { expect, test } from "vitest";
import { matchReference, titleContainment } from "../src/citations/match";
import type { S2Paper } from "../src/citations/s2";

const papers: S2Paper[] = [
  { title: "Attention Is All You Need", authors: [], arxiv: "1706.03762" },
  { title: "Deep Residual Learning for Image Recognition", authors: [], arxiv: "1512.03385", doi: "10.1109/CVPR.2016.90" },
  { title: "Identity Mappings in Deep Residual Networks", authors: [], arxiv: "1603.05027" },
  { title: "Language Models are Few-Shot Learners", authors: [], arxiv: "2005.14165" },
];
const entryVaswani = "A. Vaswani, N. Shazeer, N. Parmar, et al. Attention is all you need. In NeurIPS, 2017.";

test("titleContainment is the share of title words found in the entry", () => {
  expect(titleContainment("Attention Is All You Need", "A. Vaswani et al. Attention is all you need. NeurIPS 2017")).toBe(1);
  expect(titleContainment("Deep Residual Learning for Image Recognition", "He et al. Identity mappings in deep residual networks")).toBeLessThan(0.85);
  expect(titleContainment("Ünïcödé Títlé Wörds", "unicode title words")).toBe(1);
  expect(titleContainment("Adam", "Adam: a method")).toBe(0); // fewer than 3 title words
});

test("matchReference returns the clear best match or nothing", () => {
  expect(matchReference(entryVaswani, papers)?.arxiv).toBe("1706.03762");
  expect(matchReference("Totally unrelated words here", papers)).toBeNull();
  // two equally good candidates: ambiguous, no match
  const twins: S2Paper[] = [
    { title: "Scaling Laws for Neural Language Models", authors: [] },
    { title: "Scaling Laws for Neural Language Models", authors: [], arxiv: "2001.08361" },
  ];
  expect(matchReference("J. Kaplan et al. Scaling laws for neural language models. 2020.", twins)).toBeNull();
});
