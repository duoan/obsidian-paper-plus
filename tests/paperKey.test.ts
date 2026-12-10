import { expect, test } from "vitest";
import { paperKeyFor } from "../src/store/paperKey";

test("paperKeyFor prefers arXiv, then DOI, then the file name", () => {
  expect(paperKeyFor({ arxiv: "1706.03762" }, "whatever.pdf")).toBe("1706.03762");
  expect(paperKeyFor({ arxiv: "hep-th/9901001" }, "x.pdf")).toBe("hep-th-9901001");
  expect(paperKeyFor({ doi: "10.1145/3065386" }, "x.pdf")).toBe("doi-10.1145-3065386");
  expect(paperKeyFor({ doi: "10.1016/S0140-6736(20)30183-5" }, "x.pdf")).toBe("doi-10.1016-s0140-6736-20-30183-5");
  expect(paperKeyFor(null, "My Paper (Final) v2.pdf")).toBe("my-paper-final-v2");
  expect(paperKeyFor(null, "論文.pdf")).toBe("paper");
  expect(paperKeyFor(null, "a".repeat(200) + ".pdf")).toHaveLength(80);
});
