/** What the user asked to import. */
export type ImportRef = { arxiv: string } | { doi: string } | { s2: string };

const ARXIV_NEW = /^(?:arxiv:\s*)?(\d{4}\.\d{4,5})(?:v\d+)?$/i;
const ARXIV_OLD = /^(?:arxiv:\s*)?([a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v\d+)?$/i;
const ARXIV_URL = /arxiv\.org\/(?:abs|pdf|html)\/([^?#\s]+?)(?:\.pdf)?\/?(?:[?#].*)?$/i;
/** arXiv mints DOIs like 10.48550/arXiv.1706.03762 for its own papers. */
const ARXIV_DOI = /^10\.48550\/arxiv\.(.+)$/i;
const DOI = /^(?:doi:\s*|(?:https?:\/\/)?(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i;
const S2 = /semanticscholar\.org\/paper\/(?:[^/]+\/)?([0-9a-f]{40})(?:[/?#].*)?$/i;

/** An arXiv id (no version) from a bare id, "arXiv:" id, or old-style "archive/NNNNNNN". */
function arxivId(s: string): string | null {
  return ARXIV_NEW.exec(s)?.[1] ?? ARXIV_OLD.exec(s)?.[1] ?? null;
}

/** Read an arXiv id or URL, a DOI or doi.org link, or a Semantic Scholar paper URL. */
export function parseImportInput(input: string): ImportRef | null {
  const s = input.trim();
  if (!s) return null;
  const s2 = S2.exec(s)?.[1];
  if (s2) return { s2: s2.toLowerCase() };
  const arxiv = arxivId(ARXIV_URL.exec(s)?.[1] ?? s);
  if (arxiv) return { arxiv };
  const doi = DOI.exec(s)?.[1]?.toLowerCase();
  if (!doi) return null;
  const viaArxiv = ARXIV_DOI.exec(doi)?.[1];
  const id = viaArxiv ? arxivId(viaArxiv) : null;
  return id ? { arxiv: id } : { doi };
}

/** How to import a paper another service found: by its arXiv id, else DOI, else Semantic Scholar id. */
export function refForPaper(p: { arxiv?: string; doi?: string; s2Id?: string } | null | undefined): ImportRef | null {
  return p?.arxiv ? { arxiv: p.arxiv } : p?.doi ? { doi: p.doi } : p?.s2Id ? { s2: p.s2Id } : null;
}
