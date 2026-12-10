import { expect, test } from "vitest";
import { guessTitle, parseIdentifiers } from "../src/citations/ids";

test("parseIdentifiers finds new and old arXiv ids only with an arXiv marker", () => {
  expect(parseIdentifiers("arXiv preprint arXiv:1706.03762, 2017.")).toEqual({ arxiv: "1706.03762" });
  expect(parseIdentifiers("CoRR abs/2401.04088v2.")).toEqual({ arxiv: "2401.04088" });
  expect(parseIdentifiers("http://arxiv.org/abs/hep-th/9901001")).toEqual({ arxiv: "hep-th/9901001", url: "http://arxiv.org/abs/hep-th/9901001" });
  expect(parseIdentifiers("Pages 1706.03762 of nothing")).toEqual({});
});

test("parseIdentifiers finds DOIs and trims trailing punctuation", () => {
  expect(parseIdentifiers("https://doi.org/10.18653/v1/N19-1423.").doi).toBe("10.18653/v1/N19-1423");
  expect(parseIdentifiers("doi:10.1145/3065386").doi).toBe("10.1145/3065386");
  expect(parseIdentifiers("(doi: 10.1038/nature14539);").doi).toBe("10.1038/nature14539");
});

test("parseIdentifiers keeps other URLs", () => {
  expect(parseIdentifiers("Code: https://github.com/foo/bar.")).toEqual({ url: "https://github.com/foo/bar" });
});

test("guessTitle prefers quoted titles, then the first non-author segment", () => {
  expect(guessTitle("A. Vaswani, N. Shazeer, N. Parmar, et al. Attention is all you need. In NeurIPS, 2017.")).toBe("Attention is all you need");
  expect(guessTitle("Kaiming He, Xiangyu Zhang. “Deep residual learning,” CVPR 2016.")).toBe("Deep residual learning");
  expect(guessTitle("Brown, T., Mann, B. (2020). Language models are few-shot learners. NeurIPS.")).toBe("Language models are few-shot learners");
  expect(guessTitle("[3] K. He, X. Zhang, S. Ren, and J. Sun. Deep residual learning for image recognition. In CVPR, 2016.")).toBe("Deep residual learning for image recognition");
  expect(guessTitle("Smith.")).toBeNull();
});

test("a DOI cut off after a slash is not a DOI", () => {
  expect(parseIdentifiers("In ACL, 2019. doi: 10.18653/v1/ N19").doi).toBeUndefined();
  expect(parseIdentifiers("https://doi.org/10.18653/v1/").doi).toBeUndefined();
});

test("a doi.org URL whose DOI was cut off after a slash is dropped too", () => {
  expect(parseIdentifiers("https://doi.org/10.18653/v1/").url).toBeUndefined();
  expect(parseIdentifiers("https://doi.org/10.18653/v1/N19-1423").url).toBe("https://doi.org/10.18653/v1/N19-1423");
});
