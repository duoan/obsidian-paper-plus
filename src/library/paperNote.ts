import { normalizePath, type App, type TFile } from "obsidian";
import type { PaperPlusSettings } from "../settings";
import { paperNoteKey, wikilinkTarget } from "./frontmatter";
import { minimalPaperNote } from "./noteTemplate";
import { sanitizeTitle } from "./sanitize";

/** The paper note whose frontmatter `pdf` links to this PDF and carries a pp-key. */
export function findNoteForPdf(app: App, pdf: TFile): { note: TFile; key: string } | null {
  for (const note of app.vault.getMarkdownFiles()) {
    const fm = app.metadataCache.getFileCache(note)?.frontmatter;
    const key = paperNoteKey(fm);
    const target = wikilinkTarget(fm?.pdf);
    if (!key || !target) continue;
    if (app.metadataCache.getFirstLinkpathDest(target, note.path) === pdf) return { note, key };
  }
  return null;
}

/** The path of the PDF a paper note's `pdf` property links to (the raw target when it doesn't resolve). */
export function notePdfPath(app: App, note: TFile): string | null {
  const target = wikilinkTarget(app.metadataCache.getFileCache(note)?.frontmatter?.pdf);
  if (!target) return null;
  return app.metadataCache.getFirstLinkpathDest(target, note.path)?.path ?? target;
}

/** The first note whose frontmatter pp-key is `key`. */
export function findPaperNote(app: App, key: string): TFile | null {
  for (const note of app.vault.getMarkdownFiles()) {
    if (paperNoteKey(app.metadataCache.getFileCache(note)?.frontmatter) === key) return note;
  }
  return null;
}

/** A free path "<folder>/<name>.md", adding " 2", " 3"… so an existing file is never overwritten. */
export function freeNotePath(app: App, folder: string, name: string): string {
  for (let n = 1; ; n++) {
    const path = normalizePath(`${folder}/${name}${n > 1 ? ` ${n}` : ""}.md`);
    if (!app.vault.getAbstractFileByPath(path)) return path;
  }
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  let path = "";
  for (const part of folder.split("/").filter(Boolean)) {
    path = path ? `${path}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(path)) await app.vault.createFolder(path);
  }
}

/** The paper's note, creating a minimal one if there is none yet. */
export async function ensurePaperNote(app: App, settings: PaperPlusSettings, key: string, pdf: TFile, title: string): Promise<TFile> {
  const existing = findPaperNote(app, key);
  if (existing) return existing;
  await ensureFolder(app, settings.notesFolder);
  const path = freeNotePath(app, settings.notesFolder, sanitizeTitle(title));
  const date = new Date();
  const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return app.vault.create(path, minimalPaperNote({ key, title, pdfPath: pdf.path, date: ymd }));
}
