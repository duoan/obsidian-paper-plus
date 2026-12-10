export interface PaperIdentifiers {
  arxiv?: string;
  doi?: string;
  url?: string;
}

const DOI = /\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
const ARXIV_NEW = /(?:arXiv:\s*|abs\/|arxiv\.org\/(?:abs|pdf)\/)(\d{4}\.\d{4,5})(?:v\d+)?/i;
const ARXIV_OLD = /\b([a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?\b/;
const URL = /https?:\/\/[^\s<>"“”]+/i;

/** Strip sentence punctuation from the end; a ")" only when it closes nothing inside. */
function trimTrailing(s: string): string {
  let out = s;
  for (;;) {
    const last = out.at(-1);
    if (last === "." || last === "," || last === ";" || last === "]") out = out.slice(0, -1);
    else if (last === ")" && (out.match(/\(/g)?.length ?? 0) < (out.match(/\)/g)?.length ?? 0)) out = out.slice(0, -1);
    else return out;
  }
}

/** arXiv id, DOI and first URL mentioned in a reference entry. */
export function parseIdentifiers(text: string): PaperIdentifiers {
  const ids: PaperIdentifiers = {};
  const arxiv = ARXIV_NEW.exec(text)?.[1] ?? (/arxiv/i.test(text) ? ARXIV_OLD.exec(text)?.[1] : undefined);
  if (arxiv) ids.arxiv = arxiv;
  const doi = DOI.exec(text)?.[0];
  // A DOI ending in "/" was cut off (e.g. at a line break) and would open "DOI not found".
  if (doi && !trimTrailing(doi).endsWith("/")) ids.doi = trimTrailing(doi);
  const url = URL.exec(text)?.[0];
  if (url && !/doi\.org\/10\.[^\s]*\/$/i.test(trimTrailing(url))) ids.url = trimTrailing(url);
  return ids;
}

function isAuthorSegment(segment: string): boolean {
  return (
    (segment.match(/,/g)?.length ?? 0) >= 2 ||
    /\bet al\b/i.test(segment) ||
    / and /.test(segment) ||
    /\b[A-Z]\.\s/.test(segment)
  );
}

/** Best guess at the title inside a reference entry, or null. */
export function guessTitle(entry: string): string | null {
  let s = entry.replace(/^\s*(\[\d+\]|\d+\.)\s*/, "");
  const quoted = /[“"]([^”"]+)[”"]/.exec(s)?.[1];
  if (quoted) return quoted.trim().replace(/[,.]$/, "").trim() || null;
  s = s.replace(/\(\d{4}[a-z]?\)\.?/, "");
  for (const segment of s.split(/\.\s+/).map((x) => x.trim())) {
    if (!segment || isAuthorSegment(segment)) continue;
    if (segment.split(/\s+/).length >= 3) return segment.replace(/[.,]$/, "");
  }
  return null;
}
