const MAX_TITLE = 120;

/**
 * A paper title that is safe as a note file name and inside [[links]]. Paper notes and reference
 * links both use it, so an unresolved [[Title]] link starts working once the paper is imported.
 */
export function sanitizeTitle(title: string): string {
  const cleaned = title
    .replace(/:/g, " - ")
    .replace(/[|/\\]/g, " - ")
    .replace(/["*?<>#^[\]]/g, "")
    .replace(/\s+/g, " ")
    .replace(/(\s-\s*)+/g, " - ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "");
  const short = cleaned.slice(0, MAX_TITLE).replace(/[\s.-]+$/, "");
  return short || "Untitled paper";
}
