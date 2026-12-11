import { expect, test } from "vitest";
import { firstPageTitle, sameTitle } from "../src/library/titleMatch";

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

const item = (str: string, h: number, y: number): { str: string; h: number; y: number } => ({ str, h, y });

test("firstPageTitle: the text in page 1's largest font, lines joined", () => {
  const items = [
    item("Journal of Machine Learning Research 15 (2014) 1929-1958", 9, 760),
    item("Dropout: A Simple Way to Prevent Neural Networks from", 17.2, 700),
    item("Overfitting", 17.2, 680),
    item("Nitish Srivastava", 11, 640),
    item("Abstract", 12, 560),
    item("Deep neural nets with a large number of parameters are very powerful machine learning systems.", 10, 540),
  ];
  expect(firstPageTitle(items)).toBe("Dropout: A Simple Way to Prevent Neural Networks from Overfitting");
});

test("firstPageTitle: a big logo or drop cap too short to be a title is skipped for the next size", () => {
  const items = [item("IEEE", 30, 780), item("", 24, 700), item("Learning Transferable Visual Models", 20, 700), item(" ", 20, 690), item("From Natural Language Supervision", 20.1, 680), item("Alec Radford", 12, 650)];
  expect(firstPageTitle(items)).toBe("Learning Transferable Visual Models From Natural Language Supervision");
});

test("firstPageTitle: nothing that looks like a title is null", () => {
  expect(firstPageTitle([])).toBeNull();
  expect(firstPageTitle([item("1", 40, 700), item("Hi", 30, 600)])).toBeNull();
  expect(firstPageTitle([item("x".repeat(400), 20, 700)])).toBeNull();
});

const at = (str: string, h: number, x: number, w: number, y = 700): { str: string; h: number; x: number; y: number; w: number } => ({ str, h, x, y, w });

test("firstPageTitle: a small-caps title (big initials, the rest one size down) is read whole", () => {
  const items = [
    at("N", 17, 100, 12), at("EURAL", 13.6, 112, 50), at("M", 17, 166, 15), at("ACHINE", 13.6, 181, 60),
    at("T", 17, 245, 11), at("RANSLATION", 13.6, 256, 100),
    at("S", 17, 100, 10, 680), at("ELF", 13.6, 110, 25, 680), at("-", 17, 135, 5, 680), at("A", 17, 140, 12, 680), at("TTENTIVE", 13.6, 152, 70, 680),
    at("Dzmitry Bahdanau", 10, 100, 80, 650), at("Abstract", 13.6, 100, 60, 500),
  ];
  expect(firstPageTitle(items)).toBe("NEURAL MACHINE TRANSLATION SELF-ATTENTIVE");
});

test("firstPageTitle: a word split across two pieces of text is joined back", () => {
  expect(firstPageTitle([at("Atten", 17, 100, 40), at("tion Is All You Need", 17, 140, 150), at("Ashish Vaswani", 11, 100, 70, 660)])).toBe(
    "Attention Is All You Need",
  );
});

test("firstPageTitle: initials with nothing to join them to are no title", () => {
  const initials = ["N", "M", "T", "J", "L", "A", "T"].map((c, i) => at(c, 17, 100 + 60 * i, 12));
  expect(firstPageTitle(initials)).toBeNull();
});
