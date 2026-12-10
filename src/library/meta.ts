/** What Paper Plus knows about a paper, from whichever source answered. */
export interface PaperMeta {
  title: string;
  authors: string[];
  year?: number;
  venue?: string;
  arxiv?: string;
  doi?: string;
  url?: string;
  abstract?: string;
  pdfUrl?: string;
  s2Id?: string;
}

const OPTIONAL = ["year", "venue", "arxiv", "doi", "url", "abstract", "pdfUrl", "s2Id"] as const;

/** Combine sources in order of trust: per field, the first non-empty value wins. */
export function mergeMeta(...metas: Array<PaperMeta | null>): PaperMeta | null {
  const present = metas.filter((m): m is PaperMeta => m !== null);
  if (!present.length) return null;
  const out: PaperMeta = {
    title: present.find((m) => m.title.trim())?.title.trim() ?? "",
    authors: present.find((m) => m.authors.length)?.authors ?? [],
  };
  for (const field of OPTIONAL) {
    const value = present.map((m) => m[field]).find((v) => v !== undefined && v !== "");
    if (value !== undefined) Object.assign(out, { [field]: value });
  }
  return out;
}
