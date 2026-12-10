import type { Http } from "../net/http";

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
