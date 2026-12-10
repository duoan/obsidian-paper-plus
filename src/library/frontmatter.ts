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
