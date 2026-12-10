const MAX_SLUG = 80;

function slug(s: string, allowed: RegExp): string {
  return s.toLowerCase().replace(allowed, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/** Stable folder-safe key for a paper: arXiv id, else DOI, else the file name (letters of any script kept). */
export function paperKeyFor(ids: { arxiv?: string; doi?: string } | null, fileName: string): string {
  if (ids?.arxiv) return ids.arxiv.replace(/\//g, "-");
  if (ids?.doi) return "doi-" + slug(ids.doi, /[^a-z0-9.]+/g);
  const base = (fileName.split("/").pop() ?? fileName).replace(/\.pdf$/i, "");
  return [...slug(base, /[^\p{L}\p{N}]+/gu)].slice(0, MAX_SLUG).join("").replace(/-$/, "") || "paper";
}

/** FNV-1a, as 6 base-36 characters. */
function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).padStart(6, "0").slice(-6);
}

/**
 * A file-name key is only a guess: two PDFs can share a name (`main.pdf` in two folders). When the
 * key's paper note already belongs to another PDF, give this one its own key (stable for its path;
 * once its note exists, the note's link keeps the key across moves).
 */
export function fallbackKey(key: string, pdfPath: string, claimedBy: string | null): string {
  if (!claimedBy || claimedBy === pdfPath) return key;
  return `${key}-${shortHash(pdfPath)}`;
}
