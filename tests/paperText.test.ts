import { expect, test } from "vitest";
import { extractPaperText } from "../src/ai/paperText";

type Item = { str: string; hasEOL?: boolean } | { type: string };
const doc = (pages: Item[][]) => ({
  numPages: pages.length,
  getPage: async (n: number) => ({ getTextContent: async () => ({ items: pages[n - 1] ?? [] }) }),
});

test("extractPaperText: pages in order, items in pdf.js's reading order, line ends kept, marked-content entries skipped", async () => {
  const text = await extractPaperText(
    doc([
      [{ str: "Attention Is All" }, { str: " " }, { str: "You Need", hasEOL: true }, { type: "beginMarkedContent" }, { str: "Abstract" }],
      [{ str: "1 Introduction", hasEOL: true }, { str: "Recurrent models" }],
    ]),
  );
  expect(text).toBe("--- Page 1 ---\nAttention Is All You Need\nAbstract\n\n--- Page 2 ---\n1 Introduction\nRecurrent models");
});

test("extractPaperText: a PDF with no text layer gives an empty string", async () => {
  expect((await extractPaperText(doc([[], [{ str: "  " }]]))).trim().replace(/--- Page \d+ ---/g, "").trim()).toBe("");
});

test("extractPaperText: stops at a page boundary past the limit and says how far it got", async () => {
  const page = [{ str: "x".repeat(60) }];
  const text = await extractPaperText(doc([page, page, page, page]), 150);
  expect(text).toContain("--- Page 2 ---");
  expect(text).not.toContain("--- Page 3 ---");
  expect(text.endsWith("[Text cut off after page 2 of 4.]")).toBe(true);
});
