export interface PdfSubpath {
  page?: number;
  ann?: string;
}

/** Parse a PDF link subpath like `#page=3&ann=k3j2`. Unknown keys (Obsidian's `selection`, `color`) are ignored. */
export function parseSubpath(subpath: string | undefined): PdfSubpath {
  const out: PdfSubpath = {};
  if (!subpath) return out;
  for (const part of subpath.replace(/^#/, "").split("&")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1);
    if (key === "page" && /^\d+$/.test(value)) out.page = Number(value);
    else if (key === "ann" && /^[\w-]+$/.test(value)) out.ann = value;
  }
  return out;
}

export function clampPage(page: number, numPages: number): number {
  return Math.min(Math.max(1, Math.floor(page)), Math.max(1, numPages));
}
