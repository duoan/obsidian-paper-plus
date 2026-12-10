const MAX_SLUG = 80;

function slug(s: string, allowed: RegExp): string {
  return s.toLowerCase().replace(allowed, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/** Stable folder-safe key for a paper: arXiv id, else DOI, else the file name. */
export function paperKeyFor(ids: { arxiv?: string; doi?: string } | null, fileName: string): string {
  if (ids?.arxiv) return ids.arxiv.replace(/\//g, "-");
  if (ids?.doi) return "doi-" + slug(ids.doi, /[^a-z0-9.]+/g);
  const base = (fileName.split("/").pop() ?? fileName).replace(/\.pdf$/i, "");
  return slug(base, /[^a-z0-9]+/g).slice(0, MAX_SLUG).replace(/-$/, "") || "paper";
}
