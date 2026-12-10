/** The link target of a frontmatter value like "[[Papers/pdf/x.pdf|alias]]" (or a bare path). */
export function wikilinkTarget(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^\s*!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]\s*$/.exec(value);
  const target = (m?.[1] ?? value).trim();
  return target || null;
}

/** A frontmatter pp-key as a string (YAML may have parsed an arXiv id as a number). */
export function frontmatterKey(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** The pp-key of a paper note; null for other notes and for Paper Plus's own data files (they carry pp-data). */
export function paperNoteKey(frontmatter: Record<string, unknown> | undefined): string | null {
  if (!frontmatter || frontmatter["pp-data"] !== undefined) return null;
  return frontmatterKey(frontmatter["pp-key"]);
}

/**
 * The paper a `paper-plus` block shows: its own `key:` line, else its note's pp-key. Reading view
 * passes the note's frontmatter in the render context; Live Preview doesn't, so the metadata cache's
 * copy is the fallback.
 */
export function blockKey(explicit: string | null, ...frontmatters: Array<Record<string, unknown> | undefined>): string | null {
  if (explicit) return explicit;
  for (const fm of frontmatters) {
    const key = paperNoteKey(fm);
    if (key) return key;
  }
  return null;
}
