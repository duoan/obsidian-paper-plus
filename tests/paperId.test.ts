import { expect, test } from "vitest";
import { identifyPaper } from "../src/citations/paperId";

test("identifyPaper uses the file name, then the arXiv stamp, then the metadata DOI", () => {
  expect(identifyPaper("1706.03762.pdf", "", undefined)).toEqual({ arxiv: "1706.03762" });
  expect(identifyPaper("2401.04088v2.pdf", "", undefined)).toEqual({ arxiv: "2401.04088" });
  expect(identifyPaper("paper.pdf", "arXiv:2401.04088v1 [cs.LG] 8 Jan 2024", undefined)).toEqual({ arxiv: "2401.04088" });
  expect(identifyPaper("x.pdf", "no ids here", "10.1145/3065386")).toEqual({ doi: "10.1145/3065386" });
  expect(identifyPaper("x.pdf", "Published at https://doi.org/10.1145/3065386.", undefined)).toEqual({ doi: "10.1145/3065386" });
  expect(identifyPaper("x.pdf", "nothing", undefined)).toBeNull();
});
