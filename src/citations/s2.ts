import type { Http } from "../net/http";
import type { ImportRef } from "../library/importInput";
import type { PaperMeta } from "../library/meta";

export interface S2Paper {
  title: string;
  year?: number;
  authors: string[];
  abstract?: string;
  url?: string;
  arxiv?: string;
  doi?: string;
}

interface S2Raw {
  title?: string | null;
  year?: number | null;
  authors?: Array<{ name?: string | null }> | null;
  abstract?: string | null;
  url?: string | null;
  externalIds?: { ArXiv?: string; DOI?: string } | null;
}

const FIELDS = "title,externalIds,url,year,authors,abstract";

/**
 * The open paper's reference list from Semantic Scholar: [] when S2 doesn't know the paper (404),
 * null when the lookup failed (rate limit, server error, offline), so the caller can try again later.
 */
export async function fetchReferences(http: Http, paper: { arxiv?: string; doi?: string }, apiKey?: string): Promise<S2Paper[] | null> {
  const id = paper.arxiv ? `ARXIV:${paper.arxiv}` : paper.doi ? `DOI:${paper.doi}` : null;
  if (!id) return [];
  const url = `https://api.semanticscholar.org/graph/v1/paper/${encodeURI(id)}/references?fields=${FIELDS}&limit=1000`;
  try {
    const res = await http.getJson(url, apiKey ? { "x-api-key": apiKey } : undefined);
    if (res.status === 404) return [];
    if (res.status !== 200) return null;
    const rows = (res.json as { data?: Array<{ citedPaper?: S2Raw | null }> } | null)?.data ?? [];
    return rows.flatMap(({ citedPaper: p }) => (p?.title ? [toPaper(p, p.title)] : []));
  } catch {
    return null;
  }
}

function toPaper(p: S2Raw, title: string): S2Paper {
  const paper: S2Paper = { title, authors: (p.authors ?? []).flatMap((a) => (a.name ? [a.name] : [])) };
  if (p.year) paper.year = p.year;
  if (p.abstract) paper.abstract = p.abstract;
  if (p.url) paper.url = p.url;
  if (p.externalIds?.ArXiv) paper.arxiv = p.externalIds.ArXiv;
  if (p.externalIds?.DOI) paper.doi = p.externalIds.DOI;
  return paper;
}

interface S2PaperRaw extends S2Raw {
  paperId?: string | null;
  venue?: string | null;
  openAccessPdf?: { url?: string | null } | null;
}

const PAPER_FIELDS = "paperId,title,authors,year,venue,externalIds,abstract,openAccessPdf,url";
const S2_API = "https://api.semanticscholar.org/graph/v1/paper";

function toMeta(p: S2PaperRaw): PaperMeta | null {
  const title = p.title?.trim();
  if (!title) return null;
  const { abstract, arxiv, doi, url, year, authors } = toPaper(p, title);
  const meta: PaperMeta = { title, authors };
  if (year) meta.year = year;
  if (p.venue) meta.venue = p.venue;
  if (arxiv) meta.arxiv = arxiv;
  if (doi) meta.doi = doi.toLowerCase();
  if (url) meta.url = url;
  if (abstract) meta.abstract = abstract;
  if (p.openAccessPdf?.url) meta.pdfUrl = p.openAccessPdf.url;
  if (p.paperId) meta.s2Id = p.paperId;
  return meta;
}

async function getPaper(http: Http, url: string, apiKey: string | undefined, pick: (json: unknown) => S2PaperRaw | null | undefined): Promise<PaperMeta | null> {
  try {
    const res = await http.getJson(url, apiKey ? { "x-api-key": apiKey } : undefined);
    if (res.status !== 200) return null;
    const raw = pick(res.json);
    return raw ? toMeta(raw) : null;
  } catch {
    return null;
  }
}

/** One paper's metadata from Semantic Scholar, by arXiv id, DOI or S2 id; null if unknown or the lookup failed. */
export function fetchS2Paper(http: Http, ref: ImportRef, apiKey?: string): Promise<PaperMeta | null> {
  const id = "arxiv" in ref ? `ARXIV:${ref.arxiv}` : "doi" in ref ? `DOI:${ref.doi}` : ref.s2;
  return getPaper(http, `${S2_API}/${encodeURI(id)}?fields=${PAPER_FIELDS}`, apiKey, (json) => json as S2PaperRaw | null);
}

/**
 * The paper Semantic Scholar matches to a title; null when it has none (404), undefined when the lookup failed
 * (busy, as its keyless pool often is, or offline), so a caller can retry.
 */
export async function matchS2Title(http: Http, title: string, apiKey?: string): Promise<PaperMeta | null | undefined> {
  const url = `${S2_API}/search/match?query=${encodeURIComponent(title)}&fields=${PAPER_FIELDS}`;
  try {
    const res = await http.getJson(url, apiKey ? { "x-api-key": apiKey } : undefined);
    if (res.status === 404) return null;
    if (res.status !== 200) return undefined;
    const raw = (res.json as { data?: S2PaperRaw[] } | null)?.data?.[0];
    return raw ? toMeta(raw) : null;
  } catch {
    return undefined;
  }
}
