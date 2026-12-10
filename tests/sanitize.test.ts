import { expect, test } from "vitest";
import { sanitizeTitle } from "../src/library/sanitize";

test("sanitizeTitle makes a file-name- and link-safe title", () => {
  expect(sanitizeTitle("Attention Is All You Need")).toBe("Attention Is All You Need");
  expect(sanitizeTitle("BERT: Pre-training of Deep Bidirectional Transformers")).toBe("BERT - Pre-training of Deep Bidirectional Transformers");
  expect(sanitizeTitle('What "is" a #hashtag [x] | y / z ^ w?')).toBe("What is a hashtag x - y - z w");
  expect(sanitizeTitle("  lots   of\nspace  ")).toBe("lots of space");
  expect(sanitizeTitle("...")).toBe("Untitled paper");
  expect(sanitizeTitle("a".repeat(300))).toHaveLength(120);
});
