import type { App, TFile } from "obsidian";
import { frontmatterKey, wikilinkTarget } from "./frontmatter";

/** The paper note whose frontmatter `pdf` links to this PDF and carries a pp-key. */
export function findNoteForPdf(app: App, pdf: TFile): { note: TFile; key: string } | null {
  for (const note of app.vault.getMarkdownFiles()) {
    const fm = app.metadataCache.getFileCache(note)?.frontmatter;
    const key = frontmatterKey(fm?.["pp-key"]);
    const target = wikilinkTarget(fm?.pdf);
    if (!key || !target) continue;
    if (app.metadataCache.getFirstLinkpathDest(target, note.path) === pdf) return { note, key };
  }
  return null;
}

/** The first note whose frontmatter pp-key is `key`. */
export function findPaperNote(app: App, key: string): TFile | null {
  for (const note of app.vault.getMarkdownFiles()) {
    if (frontmatterKey(app.metadataCache.getFileCache(note)?.frontmatter?.["pp-key"]) === key) return note;
  }
  return null;
}
