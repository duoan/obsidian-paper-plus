import { normalizePath, type App, type TFile } from "obsidian";
import type { PaperPlusSettings } from "../settings";
import { paperNoteKey, wikilinkTarget } from "./frontmatter";
import type { PaperMeta } from "./meta";
import { fillFrontmatter, minimalPaperNote, paperFrontmatter, upgradeNoteBody } from "./noteTemplate";
import { autoNamed, sanitizeTitle } from "./sanitize";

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

/**
 * Paper notes Paper+ made in this session, by key. The metadata cache reads a new note's frontmatter only seconds
 * later (longer on iCloud); until then these are the only way to find it, or the next mark would make "<title> 2".
 */
const madeNotes = new WeakMap<App, Map<string, TFile>>();
/** Paper notes being made now, by key: a second ask waits for the first instead of making another. */
const makingNotes = new WeakMap<App, Map<string, Promise<TFile>>>();

function perApp<V>(map: WeakMap<App, Map<string, V>>, app: App): Map<string, V> {
  let byKey = map.get(app);
  if (!byKey) map.set(app, (byKey = new Map<string, V>()));
  return byKey;
}

/** Paper+ made this paper note just now: find it by its key before the metadata cache has read it. */
export function rememberPaperNote(app: App, key: string, note: TFile): void {
  perApp(madeNotes, app).set(key, note);
}

/** The first note whose frontmatter pp-key is `key` (or the note Paper+ just made for it, not yet in the cache). */
export function findPaperNote(app: App, key: string): TFile | null {
  for (const note of app.vault.getMarkdownFiles()) {
    if (paperNoteKey(app.metadataCache.getFileCache(note)?.frontmatter) === key) return note;
  }
  const made = madeNotes.get(app);
  const note = made?.get(key);
  if (!note) return null;
  // Still there, and not read yet. Once read, the cache decides (above): the user may have changed its pp-key.
  if (app.vault.getAbstractFileByPath(note.path) === note && !app.metadataCache.getFileCache(note)) return note;
  made?.delete(key);
  return null;
}

/** A free path "<folder>/<name>.<ext>", adding " 2", " 3"… so an existing file is never overwritten. */
export function freeNotePath(app: App, folder: string, name: string, ext = "md"): string {
  for (let n = 1; ; n++) {
    const path = normalizePath(`${folder}/${name}${n > 1 ? ` ${n}` : ""}.${ext}`);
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

/**
 * Make a paper's note with `make`, unless it has one: found by its key, or being made right now (by a first mark or an
 * import). `made`: this call made it.
 */
export async function makePaperNote(app: App, key: string, make: () => Promise<TFile>): Promise<{ note: TFile; made: boolean }> {
  const existing = findPaperNote(app, key);
  if (existing) return { note: existing, made: false };
  const making = perApp(makingNotes, app);
  const other = making.get(key);
  if (other) return { note: await other, made: false };
  const note = (async () => {
    const made = await make();
    rememberPaperNote(app, key, made);
    return made;
  })().finally(() => making.delete(key));
  making.set(key, note);
  return { note: await note, made: true };
}

/** The paper's note, creating a minimal one if there is none yet. */
export async function ensurePaperNote(app: App, settings: PaperPlusSettings, key: string, pdf: TFile, title: string): Promise<TFile> {
  const { note } = await makePaperNote(app, key, async () => {
    await ensureFolder(app, settings.notesFolder);
    const path = freeNotePath(app, settings.notesFolder, sanitizeTitle(title));
    return app.vault.create(path, minimalPaperNote({ key, title, pdfPath: pdf.path, date: localDate() }));
  });
  return note;
}

/**
 * Bring an existing paper note up to date with fetched metadata: fill missing frontmatter (never
 * status, tags or values the user set; a made-up title is replaced), add missing sections, rewrite
 * the references block when references are given, and rename a note that still has the name Paper
 * Plus made up for it to the paper's title (when that name is free).
 */
export async function upgradePaperNote(
  app: App,
  note: TFile,
  meta: PaperMeta,
  opts: { pdfPath?: string; references?: string },
): Promise<TFile> {
  const linkedPdf = notePdfPath(app, note);
  const pdfBasename = (linkedPdf ?? opts.pdfPath ?? "").split("/").pop()?.replace(/\.pdf$/i, "") ?? "";
  let key = "";
  await app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
    key = paperNoteKey(fm) ?? "";
    const autoTitles = [note.basename, key];
    if (linkedPdf) autoTitles.push(linkedPdf.split("/").pop()?.replace(/\.pdf$/i, "") ?? "");
    fillFrontmatter(fm, paperFrontmatter(meta, opts.pdfPath ? { pdfPath: opts.pdfPath } : {}), autoTitles);
  });
  await app.vault.process(note, (text) => upgradeNoteBody(text, meta, opts.references === undefined ? {} : { references: opts.references }));
  const name = sanitizeTitle(meta.title);
  if (name !== note.basename && autoNamed(note.basename, pdfBasename, key)) {
    const folder = note.parent && !note.parent.isRoot() ? `${note.parent.path}/` : "";
    const path = normalizePath(`${folder}${name}.md`);
    // Obsidian updates links to the note (or asks, per the user's "update internal links" setting).
    if (!app.vault.getAbstractFileByPath(path)) await app.fileManager.renameFile(note, path);
  }
  return note;
}
