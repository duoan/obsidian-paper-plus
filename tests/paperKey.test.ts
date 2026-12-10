import { expect, test } from "vitest";
import { fallbackKey, paperKeyFor } from "../src/store/paperKey";

test("paperKeyFor prefers arXiv, then DOI, then the file name", () => {
  expect(paperKeyFor({ arxiv: "1706.03762" }, "whatever.pdf")).toBe("1706.03762");
  expect(paperKeyFor({ arxiv: "hep-th/9901001" }, "x.pdf")).toBe("hep-th-9901001");
  expect(paperKeyFor({ doi: "10.1145/3065386" }, "x.pdf")).toBe("doi-10.1145-3065386");
  expect(paperKeyFor({ doi: "10.1016/S0140-6736(20)30183-5" }, "x.pdf")).toBe("doi-10.1016-s0140-6736-20-30183-5");
  expect(paperKeyFor(null, "My Paper (Final) v2.pdf")).toBe("my-paper-final-v2");
  expect(paperKeyFor(null, "---.pdf")).toBe("paper");
  expect(paperKeyFor(null, "a".repeat(200) + ".pdf")).toHaveLength(80);
});

test("file-name keys keep non-Latin letters, so differently named papers don't share a key", () => {
  expect(paperKeyFor(null, "論文.pdf")).toBe("論文");
  expect(paperKeyFor(null, "Papers/注意力 机制.pdf")).toBe("注意力-机制");
  expect(paperKeyFor(null, "Über Netze.pdf")).toBe("über-netze");
  expect(paperKeyFor(null, "論文.pdf")).not.toBe(paperKeyFor(null, "注意力.pdf"));
});

test("fallbackKey: a file-name key already claimed by another PDF's note gets a stable suffix", () => {
  expect(fallbackKey("main", "a/main.pdf", null)).toBe("main");
  expect(fallbackKey("main", "a/main.pdf", "a/main.pdf")).toBe("main");
  const other = fallbackKey("main", "b/main.pdf", "a/main.pdf");
  expect(other).toMatch(/^main-[a-z0-9]{6}$/);
  expect(fallbackKey("main", "b/main.pdf", "a/main.pdf")).toBe(other);
  expect(fallbackKey("main", "c/main.pdf", "a/main.pdf")).not.toBe(other);
});
