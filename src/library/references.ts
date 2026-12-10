import type { S2Paper } from "../citations/s2";
import { paperKeyFor } from "../store/paperKey";
import { readManagedBlock, replaceManagedBlock } from "./managed";
import { sanitizeTitle } from "./sanitize";

export interface PaperIds {
  arxiv?: string;
  doi?: string;
}

/** Which paper notes the vault has, by id. */
export interface PaperIndex {
  /** The note's name (basename) for a paper, or null when it isn't in the vault. */
  noteFor(ids: PaperIds): string | null;
  /** The note's entry for a paper, by any id it shares with the note, or null. */
  entryFor(ids: PaperIds): IndexEntry | null;
}

export interface IndexEntry extends PaperIds {
  name: string;
  key: string;
  /** The note's vault path. */
  path?: string;
}

/** An index over paper notes: by arXiv id, DOI (any case), or the pp-key those ids produce. */
export function makePaperIndex(entries: IndexEntry[]): PaperIndex {
  const byArxiv = new Map<string, IndexEntry>();
  const byDoi = new Map<string, IndexEntry>();
  const byKey = new Map<string, IndexEntry>();
  for (const e of entries) {
    if (e.arxiv && !byArxiv.has(e.arxiv)) byArxiv.set(e.arxiv, e);
    if (e.doi && !byDoi.has(e.doi.toLowerCase())) byDoi.set(e.doi.toLowerCase(), e);
    if (!byKey.has(e.key)) byKey.set(e.key, e);
  }
  const entryFor = (ids: PaperIds): IndexEntry | null => {
    const viaKey = (p: PaperIds): IndexEntry | undefined => (p.arxiv || p.doi ? byKey.get(paperKeyFor(p, "")) : undefined);
    return (
      (ids.arxiv ? byArxiv.get(ids.arxiv) : undefined) ??
      (ids.doi ? byDoi.get(ids.doi.toLowerCase()) : undefined) ??
      viaKey(ids.arxiv ? { arxiv: ids.arxiv } : {}) ??
      viaKey(ids.doi ? { doi: ids.doi } : {}) ??
      null
    );
  };
  return { entryFor, noteFor: (ids) => entryFor(ids)?.name ?? null };
}

/** A URL safe inside a markdown link's parentheses. */
function mdUrl(url: string): string {
  return url.replace(/[()<> ]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

const arxivUrl = (id: string): string => `https://arxiv.org/abs/${id}`;
const doiUrl = (doi: string): string => `https://doi.org/${mdUrl(doi)}`;

/**
 * One line of a paper note's References block: a link to the cited paper's note when the vault has
 * it; otherwise an unresolved [[Title]] link — the name the note will get on import — plus its arXiv
 * or DOI link, by which it is relinked if the names end up differing.
 */
export function referenceLine(ref: S2Paper, index: PaperIndex): string {
  const year = ref.year ? ` (${ref.year})` : "";
  const ids: PaperIds = {};
  if (ref.arxiv) ids.arxiv = ref.arxiv;
  if (ref.doi) ids.doi = ref.doi;
  const note = index.noteFor(ids);
  if (note) return `- [[${note}]]${year}`;
  const link = ref.arxiv ? ` · [arXiv](${arxivUrl(ref.arxiv)})` : ref.doi ? ` · [DOI](${doiUrl(ref.doi)})` : "";
  return `- [[${sanitizeTitle(ref.title)}]]${year}${link}`;
}

/** The References block: one line per cited paper in S2's order, duplicates (same id or title) dropped. */
export function referenceLines(refs: S2Paper[], index: PaperIndex): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const ref of refs) {
    const keys = [`t:${sanitizeTitle(ref.title).toLowerCase()}`];
    if (ref.arxiv) keys.push(`a:${ref.arxiv}`);
    if (ref.doi) keys.push(`d:${ref.doi.toLowerCase()}`);
    if (keys.some((k) => seen.has(k))) continue;
    for (const k of keys) seen.add(k);
    lines.push(referenceLine(ref, index));
  }
  return lines.join("\n");
}

/** Point the reference lines that carry this paper's arXiv/DOI link at `noteName`; null if none change. */
export function relinkReferences(block: string, ids: PaperIds, noteName: string): string | null {
  const needles: string[] = [];
  if (ids.arxiv) needles.push(`(${arxivUrl(ids.arxiv)})`.toLowerCase());
  if (ids.doi) needles.push(`(${doiUrl(ids.doi)})`.toLowerCase());
  if (!needles.length) return null;
  let changed = false;
  const lines = block.split("\n").map((line) => {
    const lower = line.toLowerCase();
    if (!needles.some((n) => lower.includes(n))) return line;
    const next = line.replace(/\[\[[^\]]*\]\]/, `[[${noteName}]]`);
    if (next !== line) changed = true;
    return next;
  });
  return changed ? lines.join("\n") : null;
}

/** relinkReferences applied to a whole note's References block; null when the note doesn't change. */
export function relinkNote(text: string, ids: PaperIds, noteName: string): string | null {
  const block = readManagedBlock(text, "references");
  if (block === null) return null;
  const next = relinkReferences(block, ids, noteName);
  return next === null ? null : replaceManagedBlock(text, "references", next);
}
