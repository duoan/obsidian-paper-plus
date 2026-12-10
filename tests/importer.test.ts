import { expect, test } from "vitest";
import type { ImportRef } from "../src/library/importInput";
import { isPdf, lookupPaper, pdfDownloadUrl, type MetaSources } from "../src/library/lookup";
import type { PaperMeta } from "../src/library/meta";

const bytes = (s: string): ArrayBuffer => new TextEncoder().encode(s).buffer;

test("isPdf: a %PDF- header within the first 1024 bytes", () => {
  expect(isPdf(bytes("%PDF-1.5\n%âãÏÓ\n1 0 obj"))).toBe(true);
  expect(isPdf(bytes(`${"\n".repeat(100)}%PDF-1.7`))).toBe(true);
  expect(isPdf(bytes("<!DOCTYPE html><html><body>Sign in</body></html>"))).toBe(false);
  expect(isPdf(bytes(`${" ".repeat(1100)}%PDF-1.7`))).toBe(false);
  expect(isPdf(new ArrayBuffer(0))).toBe(false);
});

test("pdfDownloadUrl: arXiv's PDF for arXiv papers, else the open-access link, else null", () => {
  expect(pdfDownloadUrl({ title: "T", authors: [], arxiv: "1706.03762", pdfUrl: "https://x/y.pdf" })).toBe("https://arxiv.org/pdf/1706.03762");
  expect(pdfDownloadUrl({ title: "T", authors: [], arxiv: "hep-th/9901001" })).toBe("https://arxiv.org/pdf/hep-th/9901001");
  expect(pdfDownloadUrl({ title: "T", authors: [], doi: "10.1/x", pdfUrl: "https://oa.example/p.pdf" })).toBe("https://oa.example/p.pdf");
  expect(pdfDownloadUrl({ title: "T", authors: [], doi: "10.1/x" })).toBeNull();
});

const s2Attention: PaperMeta = {
  title: "Attention is All you Need",
  authors: ["Ashish Vaswani"],
  year: 2017,
  venue: "Neural Information Processing Systems",
  arxiv: "1706.03762",
  url: "https://www.semanticscholar.org/paper/204e3073870fae3d05bcbc2f6a8e263d9b72e776",
  s2Id: "204e3073870fae3d05bcbc2f6a8e263d9b72e776",
};
const arxivAttention: PaperMeta = {
  title: "Attention Is All You Need",
  authors: ["Ashish Vaswani", "Noam Shazeer"],
  year: 2017,
  arxiv: "1706.03762",
  abstract: "The dominant sequence transduction models…",
  url: "https://arxiv.org/abs/1706.03762",
  pdfUrl: "https://arxiv.org/pdf/1706.03762",
};

function sources(answers: { arxiv?: PaperMeta | null; s2?: PaperMeta | null; openalex?: PaperMeta | null }): MetaSources & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    arxiv: (id) => (calls.push(`arxiv:${id}`), Promise.resolve(answers.arxiv ?? null)),
    s2: (ref: ImportRef) => (calls.push(`s2:${JSON.stringify(ref)}`), Promise.resolve(answers.s2 ?? null)),
    openalex: (ref) => (calls.push(`openalex:${JSON.stringify(ref)}`), Promise.resolve(answers.openalex ?? null)),
  };
}

test("lookupPaper (arXiv): S2's title (what reference lists use), arXiv's abstract, the arXiv page as url", async () => {
  const src = sources({ s2: s2Attention, arxiv: arxivAttention });
  const m = await lookupPaper({ arxiv: "1706.03762" }, src);
  expect(m).toMatchObject({
    title: "Attention is All you Need",
    venue: "Neural Information Processing Systems",
    abstract: "The dominant sequence transduction models…",
    url: "https://arxiv.org/abs/1706.03762",
    s2Id: s2Attention.s2Id,
  });
  expect(src.calls.some((c) => c.startsWith("openalex"))).toBe(false); // nothing missing
});

test("lookupPaper (arXiv, S2 unavailable): arXiv plus OpenAlex for the venue", async () => {
  const src = sources({ arxiv: arxivAttention, openalex: { title: "Attention Is All You Need", authors: [], venue: "neural information processing systems" } });
  const m = await lookupPaper({ arxiv: "1706.03762" }, src);
  expect(m).toMatchObject({ title: "Attention Is All You Need", authors: ["Ashish Vaswani", "Noam Shazeer"], venue: "neural information processing systems" });
  expect(src.calls).toContain('openalex:{"arxiv":"1706.03762"}');
});

test("lookupPaper (DOI): OpenAlex alone is enough; the url is the DOI link", async () => {
  const src = sources({ openalex: { title: "Deep learning", authors: ["Yann LeCun"], year: 2015, venue: "Nature", doi: "10.1038/nature14539", abstract: "A" } });
  expect(await lookupPaper({ doi: "10.1038/nature14539" }, src)).toMatchObject({ title: "Deep learning", doi: "10.1038/nature14539", url: "https://doi.org/10.1038/nature14539" });
  expect(src.calls.some((c) => c.startsWith("arxiv"))).toBe(false);
});

test("lookupPaper (S2 id): an arXiv id S2 knows brings in arXiv's record", async () => {
  const src = sources({ s2: { ...s2Attention, abstract: undefined }, arxiv: arxivAttention });
  const m = await lookupPaper({ s2: "204e3073870fae3d05bcbc2f6a8e263d9b72e776" }, src);
  expect(src.calls).toContain("arxiv:1706.03762");
  expect(m?.abstract).toBe(arxivAttention.abstract);
});

test("lookupPaper: nothing found anywhere is null", async () => {
  expect(await lookupPaper({ doi: "10.1/none" }, sources({}))).toBeNull();
  expect(await lookupPaper({ s2: "0".repeat(40) }, sources({}))).toBeNull();
});
