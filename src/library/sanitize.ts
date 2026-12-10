const MAX_TITLE = 120;

/**
 * A paper title that is safe as a note file name and inside [[links]]. Paper notes and reference
 * links both use it, so an unresolved [[Title]] link starts working once the paper is imported.
 */
export function sanitizeTitle(title: string): string {
  return cleanName(title) || "Untitled paper";
}

/** A name safe as a file name and inside [[links]]; "" when nothing usable is left. */
export function cleanName(title: string): string {
  const cleaned = title
    .replace(/:/g, " - ")
    .replace(/[|/\\]/g, " - ")
    .replace(/["*?<>#^[\]]/g, "")
    .replace(/\s+/g, " ")
    .replace(/(\s-\s*)+/g, " - ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "");
  return cleaned.slice(0, MAX_TITLE).replace(/[\s.-]+$/, "");
}

/**
 * Whether a paper note still has a name Paper Plus made up before it knew the paper: its PDF's file
 * name or its key (plus a " 2"-style suffix added to avoid a clash). Such notes may be renamed to
 * the paper's title; any other name is the user's.
 */
export function autoNamed(noteBasename: string, pdfBasename: string, key: string): boolean {
  const name = noteBasename.replace(/ \d+$/, "");
  return [pdfBasename, key].some((n) => n && (name === n || name === sanitizeTitle(n)));
}

/** A paper's PDF file name: the same sanitized title as its note. */
export function pdfFileName(title: string): string {
  return `${sanitizeTitle(title)}.pdf`;
}

/** An arXiv id (new or old style, "/" as "-") or a DOI key: a name nobody would pick for its title. */
const ID_NAME = /^(\d{4}\.\d{4,5}|[a-z]+(-[a-z]+)*(\.[a-z]{2})?-\d{7}|doi-.+)$/i;

/**
 * Whether a paper's PDF still has a made-up name: its key or arXiv id, with an arXiv version ("v7") or a
 * " 2"-style clash suffix. Paper Plus used to save PDFs that way, and arXiv's downloads are named so. Such
 * PDFs may be renamed to the paper's title; any other name (including a file-name key like "main") is the user's.
 */
export function autoNamedPdf(basename: string, key: string, arxiv?: string): boolean {
  const name = basename.replace(/ \d+$/, "").replace(/v\d+$/, "");
  return [key, arxiv?.replace(/\//g, "-")].some((id) => !!id && ID_NAME.test(id) && name === id);
}
