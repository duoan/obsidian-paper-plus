import { expect, test } from "vitest";
import { sameTitle } from "../src/library/titleMatch";

test("sameTitle: case, punctuation, accents and spacing don't matter", () => {
  expect(sameTitle("Attention Is All You Need", "Attention is All you Need")).toBe(true);
  expect(sameTitle("BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding", "BERT - Pre-Training of Deep Bidirectional Transformers for Language Understanding.")).toBe(true);
  expect(sameTitle("Café  Société", "cafe societe")).toBe(true);
  // One small word more or less is still the same title.
  expect(sameTitle("Mixtral of Experts", "Mixtral of the Experts")).toBe(true);
});

test("sameTitle: a different paper, or a junk PDF title, is not a match", () => {
  expect(sameTitle("Microsoft Word - paper_final.docx", "Paper")).toBe(false);
  expect(sameTitle("Submission and Formatting Instructions for ICML 2024", "Instructions for Authors")).toBe(false);
  expect(sameTitle("BERT", "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding")).toBe(false);
  expect(sameTitle("Attention Is All You Need", "Attention Is Not All You Need")).toBe(false);
  expect(sameTitle("", "")).toBe(false);
});
