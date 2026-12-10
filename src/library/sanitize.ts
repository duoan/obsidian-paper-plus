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
