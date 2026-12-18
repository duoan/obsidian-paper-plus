import { expect, test, vi } from "vitest";
import type { App, TFile } from "obsidian";
import { ensurePaperNote, findPaperNote, makePaperNote } from "../src/library/paperNote";
import { DEFAULT_SETTINGS } from "../src/settings";

vi.mock("obsidian", () => ({ normalizePath: (p: string) => p }));

/**
 * A vault whose metadata cache reads new notes only when told (`index`): in Obsidian that takes up to seconds after a
 * note is made, longer on iCloud.
 */
function laggingVault(): { app: App; files: Map<string, TFile>; index: (note: TFile, frontmatter: Record<string, unknown>) => void } {
  const files = new Map<string, TFile>();
  const folders = new Set<string>();
  const cache = new Map<string, Record<string, unknown>>();
  const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 0));
  const app = {
    vault: {
      getMarkdownFiles: () => [...files.values()],
      getAbstractFileByPath: (path: string) => files.get(path) ?? (folders.has(path) ? { path } : null),
      createFolder: (path: string) => (folders.add(path), later(undefined)),
      create: (path: string) => {
        const note = { path, basename: path.slice(path.lastIndexOf("/") + 1, -3), extension: "md" } as TFile;
        files.set(path, note);
        return later(note);
      },
    },
    metadataCache: {
      getFileCache: (file: TFile) => (cache.has(file.path) ? { frontmatter: cache.get(file.path) } : null),
    },
  } as unknown as App;
  return { app, files, index: (note, frontmatter) => cache.set(note.path, frontmatter) };
}

const settings = { ...DEFAULT_SETTINGS };
const pdf = { path: "Papers/pdf/Attention.pdf", basename: "Attention" } as TFile;
const KEY = "1706.03762";

test("a paper note made a moment ago is found before the metadata cache has read it: annotating again reuses it", async () => {
  const { app, files } = laggingVault();
  const first = await ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  expect(findPaperNote(app, KEY)).toBe(first);
  const second = await ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  expect(second).toBe(first);
  expect([...files.keys()]).toEqual(["Papers/Attention Is All You Need.md"]);
});

test("two asks for a paper's note at once make one note", async () => {
  const { app, files } = laggingVault();
  const [a, b] = await Promise.all([
    ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need"),
    ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need"),
  ]);
  expect(b).toBe(a);
  expect(files.size).toBe(1);
});

test("once the metadata cache has read the note, the cache decides: a note given another pp-key isn't this paper's", async () => {
  const { app, index } = laggingVault();
  const note = await ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  index(note, { "pp-key": KEY });
  expect(findPaperNote(app, KEY)).toBe(note);
  index(note, { "pp-key": "something-else" });
  expect(findPaperNote(app, KEY)).toBeNull();
});

test("a paper note deleted before the metadata cache read it isn't found; the next mark makes a new one", async () => {
  const { app, files } = laggingVault();
  const note = await ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  files.delete(note.path);
  expect(findPaperNote(app, KEY)).toBeNull();
  const again = await ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  expect(again).not.toBe(note);
  expect([...files.keys()]).toEqual(["Papers/Attention Is All You Need.md"]);
});

test("an import making a paper's note while a first mark is making it gets that note to fill in, not a second one", async () => {
  const { app, files } = laggingVault();
  const fromMark = ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  let importMade = 0;
  const fromImport = await makePaperNote(app, KEY, () => (importMade++, Promise.reject(new Error("not called"))));
  expect(fromImport).toEqual({ note: await fromMark, made: false });
  expect(importMade).toBe(0);
  expect(files.size).toBe(1);
});

test("a first mark while an import makes the paper's note gets the imported note", async () => {
  const { app, files } = laggingVault();
  const create = (app.vault as unknown as { create: (path: string) => Promise<TFile> }).create;
  const fromImport = makePaperNote(app, KEY, () => create("Papers/Attention Is All You Need.md"));
  const fromMark = await ensurePaperNote(app, settings, KEY, pdf, "Attention Is All You Need");
  expect(await fromImport).toEqual({ note: fromMark, made: true });
  expect(findPaperNote(app, KEY)).toBe(fromMark); // and found by its key before the metadata cache has read it
  expect(files.size).toBe(1);
});
