import { parseImportInput, type ImportRef } from "./importInput";
import { isPdf } from "./lookup";

/** What a paper's web page says about it, from the tags it publishes for Google Scholar. */
export interface CitationMeta {
  title?: string;
  doi?: string;
  arxiv?: string;
  pdfUrl?: string;
}

/** A web link (http or https), for anything Import paper doesn't read as an id. */
export function isLink(input: string): boolean {
  return /^https?:\/\/\S+$/i.test(input.trim());
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** name/property → content of every <meta> tag, names lower-cased; the first of each name wins. */
function metaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = new Map<string, string>();
    for (const [, key, dq, sq, bare] of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
      if (key) attrs.set(key.toLowerCase(), dq ?? sq ?? bare ?? "");
    }
    const name = (attrs.get("name") ?? attrs.get("property"))?.toLowerCase();
    const content = attrs.get("content");
    if (name && content !== undefined && !tags.has(name)) tags.set(name, decodeEntities(content).replace(/\s+/g, " ").trim());
  }
  return tags;
}

/** A DOI from "10.x/y", "doi:10.x/y" or a doi.org link. */
function doiOf(s: string | undefined): string | undefined {
  return s ? /(?:^|doi:\s*|doi\.org\/)(10\.\d{4,9}\/\S+)$/i.exec(s.trim())?.[1] : undefined;
}

/** The Google Scholar "citation_*" tags of a paper's page (Dublin Core when those are missing). */
export function citationMeta(html: string, pageUrl: string): CitationMeta {
  const t = metaTags(html);
  const out: CitationMeta = {};
  const title = t.get("citation_title") ?? t.get("dc.title");
  if (title) out.title = title;
  const doi = doiOf(t.get("citation_doi")) ?? doiOf(t.get("dc.identifier")) ?? doiOf(t.get("prism.doi"));
  if (doi) out.doi = doi;
  const arxiv = t.get("citation_arxiv_id");
  if (arxiv) out.arxiv = arxiv;
  const pdf = t.get("citation_pdf_url");
  if (pdf) {
    try {
      out.pdfUrl = new URL(pdf, pageUrl).href;
    } catch {
      // not a usable link
    }
  }
  return out;
}

const LANDING: Array<[RegExp, string]> = [
  [/^https?:\/\/openreview\.net\/(?:pdf|attachment)\?(?:.*&)?id=([^&#]+).*$/i, "https://openreview.net/forum?id=$1"],
  [/^(https?:\/\/aclanthology\.org\/[^/]+)\.pdf$/i, "$1/"],
  [/^(https?:\/\/(?:proceedings\.neurips\.cc|papers\.nips\.cc)\/paper(?:_files\/paper)?\/\d{4})\/file\/([0-9a-f]+)-Paper(-[\w]+)?\.pdf$/i, "$1/hash/$2-Abstract$3.html"],
  [/^(https?:\/\/proceedings\.mlr\.press\/v\d+)\/([^/]+)\/\2\.pdf$/i, "$1/$2.html"],
  [/^(https?:\/\/openaccess\.thecvf\.com\/.+)\/papers\/([^/]+)\.pdf$/i, "$1/html/$2.html"],
];

/** The page with a paper's details for a PDF link on a site that has one: OpenReview, ACL Anthology, NeurIPS, PMLR, CVF. */
export function landingPage(url: string): string | null {
  for (const [re, page] of LANDING) if (re.test(url)) return url.replace(re, page);
  return null;
}

export interface LinkDeps {
  get(url: string): Promise<{ status: number; bytes: ArrayBuffer }>;
  /** The arXiv id or DOI printed in a PDF, and guesses at its title (its metadata's, page 1's), best first. */
  identifyPdf(bytes: ArrayBuffer, fileName: string): Promise<{ arxiv?: string; doi?: string; titles?: string[] }>;
  /** The paper Semantic Scholar has under exactly this title. */
  matchTitle(title: string): Promise<ImportRef | null>;
}

export type LinkResult =
  | { kind: "paper"; ref: ImportRef; pdf: { url: string; bytes?: ArrayBuffer } | null; title?: string }
  | { kind: "pdf-only"; pdf: { url: string; bytes: ArrayBuffer }; title?: string }
  | { kind: "failed"; reason: string };

/** The file name at the end of a link's path ("attention.pdf"), for ids in names like "1706.03762.pdf". */
export function linkFileName(url: string): string {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
    return decodeURIComponent(last) || "paper.pdf";
  } catch {
    return "paper.pdf";
  }
}

async function readPage(url: string, deps: LinkDeps): Promise<CitationMeta> {
  const res = await deps.get(url).catch(() => null);
  return res && res.status === 200 && !isPdf(res.bytes) ? citationMeta(new TextDecoder().decode(res.bytes), url) : {};
}

async function refFromMeta(meta: CitationMeta, deps: LinkDeps): Promise<ImportRef | null> {
  if (meta.arxiv) {
    const ref = parseImportInput(meta.arxiv);
    if (ref) return ref;
  }
  if (meta.doi) {
    const ref = parseImportInput(meta.doi);
    if (ref) return ref;
  }
  return meta.title ? deps.matchTitle(meta.title) : null;
}

/**
 * Which paper a link is, and its PDF. A PDF link is downloaded (and, on OpenReview, ACL Anthology, NeurIPS, PMLR and
 * CVF, the paper's own page read); a page is read for its citation tags and PDF link. The paper is found by its arXiv
 * id or DOI, else by its title on Semantic Scholar, else from the ids printed in the PDF. A PDF that can't be
 * identified is still returned, to be kept without a full note.
 */
export async function resolveLink(url: string, deps: LinkDeps): Promise<LinkResult> {
  const found = await resolve(url, deps);
  // OpenReview puts a browser check in front of its pages, PDFs and API; say so rather than "no paper here".
  return found.kind === "failed" && /^https?:\/\/(?:[\w-]+\.)?openreview\.net\//i.test(url) ? { kind: "failed", reason: "openreview" } : found;
}

async function resolve(url: string, deps: LinkDeps): Promise<LinkResult> {
  const page = landingPage(url);
  const res = await deps.get(url);
  let pdf: { url: string; bytes?: ArrayBuffer } | null = null;
  let meta: CitationMeta = {};
  if (res.status === 200 && isPdf(res.bytes)) {
    pdf = { url, bytes: res.bytes };
    if (page) meta = await readPage(page, deps);
  } else if (res.status === 200 || page) {
    meta = res.status === 200 ? citationMeta(new TextDecoder().decode(res.bytes), url) : await readPage(page ?? url, deps);
    if (meta.pdfUrl) pdf = { url: meta.pdfUrl };
  } else {
    return { kind: "failed", reason: `HTTP ${res.status}` };
  }
  const titled = (r: object): object => (meta.title ? { ...r, title: meta.title } : r);

  let ref = await refFromMeta(meta, deps);
  if (!ref && pdf) {
    if (!pdf.bytes) {
      const got = await deps.get(pdf.url).catch(() => null);
      pdf = got && got.status === 200 && isPdf(got.bytes) ? { url: pdf.url, bytes: got.bytes } : null;
    }
    if (pdf?.bytes) {
      const ids = await deps.identifyPdf(pdf.bytes, linkFileName(pdf.url));
      const titles = ids.titles ?? [];
      ref = ids.arxiv ? { arxiv: ids.arxiv } : ids.doi ? (parseImportInput(ids.doi) ?? { doi: ids.doi }) : null;
      for (const title of titles) {
        if (ref) break;
        ref = await deps.matchTitle(title);
        if (ref && !meta.title) meta = { ...meta, title };
      }
      if (!meta.title && titles[0]) meta = { ...meta, title: titles[0] };
    }
  }
  if (ref) return titled({ kind: "paper", ref, pdf }) as LinkResult;
  if (pdf?.bytes) return titled({ kind: "pdf-only", pdf }) as LinkResult;
  return { kind: "failed", reason: "no-paper" };
}
