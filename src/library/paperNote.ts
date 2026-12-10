import { normalizePath, type App, type TFile } from "obsidian";
import type { PaperPlusSettings } from "../settings";
import { paperNoteKey, wikilinkTarget } from "./frontmatter";
import type { PaperMeta } from "./meta";
import { fillFrontmatter, minimalPaperNote, paperFrontmatter, upgradeNoteBody } from "./noteTemplate";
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

/** Today as YYYY-MM-DD in local time. */
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export async function ensureFolder(app: App, folder: string): Promise<void> {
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
  return app.vault.create(path, minimalPaperNote({ key, title, pdfPath: pdf.path, date: localDate() }));
}

/**
 * Bring an existing paper note up to date with fetched metadata: fill missing frontmatter (never
 * status, tags or values the user set; a made-up title is replaced), add missing sections, and rewrite
 * the references block when references are given.
 */
export async function upgradePaperNote(
  app: App,
  note: TFile,
  meta: PaperMeta,
  opts: { pdfPath?: string; references?: string },
): Promise<TFile> {
  const linkedPdf = notePdfPath(app, note);
  await app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
    const autoTitles = [note.basename, paperNoteKey(fm) ?? ""];
    if (linkedPdf) autoTitles.push(linkedPdf.split("/").pop()?.replace(/\.pdf$/i, "") ?? "");
    fillFrontmatter(fm, paperFrontmatter(meta, opts.pdfPath ? { pdfPath: opts.pdfPath } : {}), autoTitles);
  });
  await app.vault.process(note, (text) => upgradeNoteBody(text, meta, opts.references === undefined ? {} : { references: opts.references }));
  return note;
}
