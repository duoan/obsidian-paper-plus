import { describe, expect, test } from "vitest";
import { citationMeta, isLink, landingPage, resolveLink, type LinkDeps } from "../src/library/linkImport";

const enc = (s: string): ArrayBuffer => new TextEncoder().encode(s).buffer;
const PDF = enc("%PDF-1.7\n1 0 obj");

describe("isLink", () => {
  test("http and https links only", () => {
    expect(isLink("https://openreview.net/forum?id=abc")).toBe(true);
    expect(isLink("  http://example.org/p.pdf ")).toBe(true);
    expect(isLink("1706.03762")).toBe(false);
    expect(isLink("openreview.net/forum?id=abc")).toBe(false);
    expect(isLink("ftp://example.org/p.pdf")).toBe(false);
  });
});

describe("citationMeta", () => {
  test("Google Scholar tags: title, DOI, arXiv id and the PDF link, in either attribute order", () => {
    const html = `<html><head>
      <meta name="citation_title" content="Attention Is All You Need">
      <meta content="10.18653/v1/2020.acl-main.1" name="citation_doi"/>
      <meta name='citation_arxiv_id' content='1706.03762'>
      <meta name="citation_pdf_url" content="https://aclanthology.org/2020.acl-main.1.pdf">
    </head></html>`;
    expect(citationMeta(html, "https://aclanthology.org/2020.acl-main.1/")).toEqual({
      title: "Attention Is All You Need",
      doi: "10.18653/v1/2020.acl-main.1",
      arxiv: "1706.03762",
      pdfUrl: "https://aclanthology.org/2020.acl-main.1.pdf",
    });
  });

  test("a relative PDF link is resolved against the page; entities in the title are decoded", () => {
    const html = `<meta name="citation_title" content="Fast &amp; Slow: Q&#39;s &#x201C;Learning&#x201D;"><meta name="citation_pdf_url" content="/pdf?id=XyZ">`;
    expect(citationMeta(html, "https://openreview.net/forum?id=XyZ")).toEqual({
      title: "Fast & Slow: Q's “Learning”",
      pdfUrl: "https://openreview.net/pdf?id=XyZ",
    });
  });

  test("a DOI given as a link or with a doi: prefix, and Dublin Core tags when there are no citation tags", () => {
    expect(citationMeta(`<meta name="citation_doi" content="https://doi.org/10.1038/nature14539">`, "https://x.org/")).toEqual({ doi: "10.1038/nature14539" });
    expect(citationMeta(`<meta name="DC.Title" content="Deep learning"><meta name="dc.identifier" content="doi:10.1038/nature14539">`, "https://x.org/")).toEqual({
      title: "Deep learning",
      doi: "10.1038/nature14539",
    });
  });

  test("a page without paper tags gives nothing", () => {
    expect(citationMeta(`<html><head><title>Home</title><meta name="description" content="A lab"></head></html>`, "https://x.org/")).toEqual({});
  });
});

describe("landingPage", () => {
  test("the paper's page for a PDF link on sites that have one", () => {
    expect(landingPage("https://openreview.net/pdf?id=YicbFdNTTy")).toBe("https://openreview.net/forum?id=YicbFdNTTy");
    expect(landingPage("https://openreview.net/attachment?id=YicbFdNTTy&name=pdf")).toBe("https://openreview.net/forum?id=YicbFdNTTy");
    expect(landingPage("https://aclanthology.org/2020.acl-main.1.pdf")).toBe("https://aclanthology.org/2020.acl-main.1/");
    expect(landingPage("https://proceedings.neurips.cc/paper_files/paper/2023/file/abc123-Paper-Conference.pdf")).toBe(
      "https://proceedings.neurips.cc/paper_files/paper/2023/hash/abc123-Abstract-Conference.html",
    );
    expect(landingPage("https://papers.nips.cc/paper/2017/file/3f5ee243-Paper.pdf")).toBe("https://papers.nips.cc/paper/2017/hash/3f5ee243-Abstract.html");
    expect(landingPage("https://proceedings.mlr.press/v202/kirchenbauer23a/kirchenbauer23a.pdf")).toBe("https://proceedings.mlr.press/v202/kirchenbauer23a.html");
    expect(landingPage("https://openaccess.thecvf.com/content/ICCV2023/papers/Kirillov_Segment_Anything_ICCV_2023_paper.pdf")).toBe(
      "https://openaccess.thecvf.com/content/ICCV2023/html/Kirillov_Segment_Anything_ICCV_2023_paper.html",
    );
  });

  test("other links have none", () => {
    expect(landingPage("https://example.org/papers/attention.pdf")).toBeNull();
    expect(landingPage("https://openreview.net/forum?id=YicbFdNTTy")).toBeNull();
  });
});

/** Fake network: url → response; records the calls. */
function deps(
  pages: Record<string, { status?: number; body: ArrayBuffer | string }>,
  opts: { ids?: { arxiv?: string; doi?: string; titles?: string[] }; titles?: Record<string, { s2: string }> } = {},
): LinkDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    get: (url) => {
      calls.push(`get ${url}`);
      const page = pages[url];
      if (!page) return Promise.resolve({ status: 404, bytes: enc("Not found") });
      return Promise.resolve({ status: page.status ?? 200, bytes: typeof page.body === "string" ? enc(page.body) : page.body });
    },
    identifyPdf: (_bytes, fileName) => {
      calls.push(`identify ${fileName}`);
      return Promise.resolve(opts.ids ?? {});
    },
    matchTitle: (title) => {
      calls.push(`match ${title}`);
      return Promise.resolve(opts.titles?.[title] ?? null);
    },
  };
}

describe("resolveLink", () => {
  test("an OpenReview PDF link: the paper from its forum page's title, the PDF from the link", async () => {
    const d = deps(
      {
        "https://openreview.net/pdf?id=Q1": { body: PDF },
        "https://openreview.net/forum?id=Q1": { body: `<meta name="citation_title" content="Scaling Laws"><meta name="citation_pdf_url" content="https://openreview.net/pdf?id=Q1">` },
      },
      { titles: { "Scaling Laws": { s2: "abc" } } },
    );
    const r = await resolveLink("https://openreview.net/pdf?id=Q1", d);
    expect(r).toEqual({ kind: "paper", ref: { s2: "abc" }, pdf: { url: "https://openreview.net/pdf?id=Q1", bytes: PDF }, title: "Scaling Laws" });
    expect(d.calls.some((c) => c.startsWith("identify"))).toBe(false);
  });

  test("a paper page with a DOI: imported by the DOI, the PDF link kept for the download", async () => {
    const d = deps({ "https://aclanthology.org/2020.acl-main.1/": { body: `<meta name="citation_title" content="T"><meta name="citation_doi" content="10.18653/v1/2020.acl-main.1"><meta name="citation_pdf_url" content="https://aclanthology.org/2020.acl-main.1.pdf">` } });
    const r = await resolveLink("https://aclanthology.org/2020.acl-main.1/", d);
    expect(r).toEqual({ kind: "paper", ref: { doi: "10.18653/v1/2020.acl-main.1" }, pdf: { url: "https://aclanthology.org/2020.acl-main.1.pdf" }, title: "T" });
    expect(d.calls).toEqual(["get https://aclanthology.org/2020.acl-main.1/"]);
  });

  test("arXiv's own DOI on a page means the arXiv paper", async () => {
    const d = deps({ "https://x.org/p": { body: `<meta name="citation_doi" content="10.48550/arXiv.1706.03762">` } });
    expect(await resolveLink("https://x.org/p", d)).toEqual({ kind: "paper", ref: { arxiv: "1706.03762" }, pdf: null });
  });

  test("a PDF on any other site: the paper from the ids printed in it", async () => {
    const d = deps({ "https://lab.example.edu/~a/attention.pdf": { body: PDF } }, { ids: { arxiv: "1706.03762", titles: ["Attention"] } });
    const r = await resolveLink("https://lab.example.edu/~a/attention.pdf", d);
    expect(r).toEqual({ kind: "paper", ref: { arxiv: "1706.03762" }, pdf: { url: "https://lab.example.edu/~a/attention.pdf", bytes: PDF }, title: "Attention" });
    expect(d.calls).toContain("identify attention.pdf");
  });

  test("a PDF with no ids: matched by the title in the PDF", async () => {
    const d = deps({ "https://x.org/a.pdf": { body: PDF } }, { ids: { titles: ["Microsoft Word - final.docx", "Deep Residual Learning"] }, titles: { "Deep Residual Learning": { s2: "r1" } } });
    expect(await resolveLink("https://x.org/a.pdf", d)).toMatchObject({ kind: "paper", ref: { s2: "r1" }, title: "Deep Residual Learning" });
    expect(d.calls.filter((c) => c.startsWith("match"))).toEqual(["match Microsoft Word - final.docx", "match Deep Residual Learning"]);
  });

  test("a PDF nobody can identify is still kept, with whatever title it has", async () => {
    const d = deps({ "https://x.org/notes.pdf": { body: PDF } }, { ids: { titles: ["Lecture notes"] } });
    expect(await resolveLink("https://x.org/notes.pdf", d)).toEqual({ kind: "pdf-only", pdf: { url: "https://x.org/notes.pdf", bytes: PDF }, title: "Lecture notes" });
  });

  test("a page whose only clue is its PDF link: the PDF is fetched and identified", async () => {
    const d = deps({ "https://x.org/p": { body: `<meta name="citation_pdf_url" content="/p.pdf">` }, "https://x.org/p.pdf": { body: PDF } }, { ids: { doi: "10.1/abc" } });
    expect(await resolveLink("https://x.org/p", d)).toEqual({ kind: "paper", ref: { doi: "10.1/abc" }, pdf: { url: "https://x.org/p.pdf", bytes: PDF } });
  });

  test("a page that names no paper and has no PDF fails, saying so", async () => {
    const d = deps({ "https://x.org/": { body: "<html><title>Home</title></html>" } });
    expect(await resolveLink("https://x.org/", d)).toEqual({ kind: "failed", reason: "no-paper" });
  });

  test("OpenReview, which only lets browsers in, fails with its own reason", async () => {
    const shell = "<html><head><title>Verifying your browser | OpenReview</title></head></html>";
    const d = deps({ "https://openreview.net/forum?id=Q1": { body: shell }, "https://openreview.net/pdf?id=Q1": { status: 403, body: "{}" } });
    expect(await resolveLink("https://openreview.net/forum?id=Q1", d)).toEqual({ kind: "failed", reason: "openreview" });
    expect(await resolveLink("https://openreview.net/pdf?id=Q1", d)).toEqual({ kind: "failed", reason: "openreview" });
  });

  test("an error status fails with it", async () => {
    const d = deps({ "https://x.org/p": { status: 403, body: "Forbidden" } });
    expect(await resolveLink("https://x.org/p", d)).toEqual({ kind: "failed", reason: "HTTP 403" });
  });
});
