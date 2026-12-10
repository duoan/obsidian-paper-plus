import { paperNoteKey, wikilinkTarget } from "./frontmatter";

/** Concept names from paper notes' `keywords` (links or plain text), deduped ignoring case, sorted. */
export function conceptNames(frontmatters: unknown[]): string[] {
  const byLower = new Map<string, string>();
  for (const fm of frontmatters) {
    if (!fm || typeof fm !== "object") continue;
    const record = fm as Record<string, unknown>;
    if (!paperNoteKey(record)) continue;
    const keywords: unknown[] = Array.isArray(record.keywords) ? record.keywords : [record.keywords];
    for (const k of keywords) {
      const name = wikilinkTarget(k);
      if (name && !byLower.has(name.toLowerCase())) byLower.set(name.toLowerCase(), name);
    }
  }
  return [...byLower.values()].sort((a, b) => a.localeCompare(b));
}

/** A new concept note. Its backlinks list the papers; the body only says so. */
export function conceptNote(): string {
  return '---\ntags: ["concept"]\n---\n\nPapers that mention this concept link here.\n';
}
