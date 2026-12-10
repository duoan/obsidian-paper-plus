import type { App, TFile } from "obsidian";
import { paperIds, paperNoteKey } from "./frontmatter";
import { makePaperIndex, relinkNote, type IndexEntry, type PaperIds, type PaperIndex } from "./references";

/** The vault's paper notes (those with a pp-key), by arXiv id, DOI and pp-key. */
export function buildPaperIndex(app: App): PaperIndex {
  const entries: IndexEntry[] = [];
  for (const note of app.vault.getMarkdownFiles()) {
    const fm = app.metadataCache.getFileCache(note)?.frontmatter;
    const key = paperNoteKey(fm);
    if (key) entries.push({ name: note.basename, key, path: note.path, ...paperIds(fm) });
  }
  return makePaperIndex(entries);
}

/** Point other paper notes' reference lines for this paper at `note`; returns how many notes changed. */
export async function relinkVault(app: App, ids: PaperIds, note: TFile): Promise<number> {
  if (!ids.arxiv && !ids.doi) return 0;
  let changed = 0;
  for (const other of app.vault.getMarkdownFiles()) {
    if (other === note || !paperNoteKey(app.metadataCache.getFileCache(other)?.frontmatter)) continue;
    if (relinkNote(await app.vault.cachedRead(other), ids, note.basename) === null) continue;
    await app.vault.process(other, (text) => relinkNote(text, ids, note.basename) ?? text);
    changed++;
  }
  return changed;
}
