import { describe, expect, test } from "vitest";
import { autoNamedPdf, pdfFileName, sanitizeTitle } from "../src/library/sanitize";

test("sanitizeTitle makes a file-name- and link-safe title", () => {
  expect(sanitizeTitle("Attention Is All You Need")).toBe("Attention Is All You Need");
  expect(sanitizeTitle("BERT: Pre-training of Deep Bidirectional Transformers")).toBe("BERT - Pre-training of Deep Bidirectional Transformers");
  expect(sanitizeTitle('What "is" a #hashtag [x] | y / z ^ w?')).toBe("What is a hashtag x - y - z w");
  expect(sanitizeTitle("  lots   of\nspace  ")).toBe("lots of space");
  expect(sanitizeTitle("...")).toBe("Untitled paper");
  expect(sanitizeTitle("a".repeat(300))).toHaveLength(120);
});

describe("pdfFileName", () => {
  test("a PDF is named like its paper note: the sanitized title", () => {
    expect(pdfFileName("Attention is All you Need")).toBe("Attention is All you Need.pdf");
    expect(pdfFileName("BERT: Pre-training of Deep Bidirectional Transformers")).toBe("BERT - Pre-training of Deep Bidirectional Transformers.pdf");
    expect(pdfFileName("")).toBe("Untitled paper.pdf");
  });
});

describe("autoNamedPdf", () => {
  test("a PDF named by its key or arXiv id (with a version or a clash suffix) has a made-up name", () => {
    expect(autoNamedPdf("1706.03762", "1706.03762", "1706.03762")).toBe(true);
    expect(autoNamedPdf("1706.03762v7", "1706.03762", "1706.03762")).toBe(true);
    expect(autoNamedPdf("1706.03762 2", "1706.03762", "1706.03762")).toBe(true);
    expect(autoNamedPdf("hep-th-9901001", "hep-th-9901001", "hep-th/9901001")).toBe(true);
    expect(autoNamedPdf("doi-10.1162-neco.1997.9.8.1735", "doi-10.1162-neco.1997.9.8.1735")).toBe(true);
  });

  test("any other name is the user's", () => {
    expect(autoNamedPdf("Vaswani 2017 - Attention", "1706.03762", "1706.03762")).toBe(false);
    expect(autoNamedPdf("Attention is All you Need", "1706.03762", "1706.03762")).toBe(false);
    expect(autoNamedPdf("main", "main", undefined)).toBe(false);
    expect(autoNamedPdf("1706.03762-notes", "1706.03762", "1706.03762")).toBe(false);
  });
});
