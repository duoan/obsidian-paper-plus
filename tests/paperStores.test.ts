import { expect, test } from "vitest";
import { PaperStores } from "../src/store/paperStores";
import type { VaultIO } from "../src/store/vaultIO";
import { writeFile, type VaultOps } from "../src/store/vaultWrite";
import { DEFAULT_SETTINGS } from "../src/settings";

function memoryVault(): VaultIO & { files: Map<string, string> } {
  const files = new Map<string, string>();
  return {
    files,
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/"))),
    read: (path) => Promise.resolve(files.get(path) ?? null),
    write: (path, data) => (files.set(path, data), Promise.resolve()),
  };
}

const host = { settings: { ...DEFAULT_SETTINGS }, deviceId: "mac-aaaa" };
const OWN = "Papers/_data/k/annotations.mac-aaaa.md";

test("a store that failed to load isn't kept: the next acquire reads again", async () => {
  const io = memoryVault();
  io.files.set(OWN, "not yet downloaded");
  let down = true;
  const flaky: VaultIO = { ...io, read: (p) => (down ? Promise.reject(new Error("offline")) : io.read(p)) };
  const stores = new PaperStores(host, flaky);
  await expect(stores.acquire("annotations", "k", "a.pdf")).rejects.toThrow("offline");
  down = false;
  const store = await stores.acquire("annotations", "k", "a.pdf");
  expect(store.all()).toEqual([]);
});

test("renaming the PDF updates the path written into annotation links", async () => {
  const io = memoryVault();
  const stores = new PaperStores(host, io);
  const store = await stores.acquire("annotations", "k", "Papers/pdf/a.pdf");
  stores.pdfRenamed("Papers/pdf/a.pdf", "Papers/pdf/b.pdf");
  store.put({ id: "h1", ts: 0, kind: "highlight", page: 2, rects: [[1, 2, 3, 4]], color: "#ffd400", quote: "x", created: 1, author: "mac-aaaa" });
  await store.flush();
  expect(io.files.get(OWN)).toContain("[[Papers/pdf/b.pdf#page=2");
  expect(io.files.get(OWN)).not.toContain("a.pdf");
  expect(stores.pdfPath("k")).toBe("Papers/pdf/b.pdf");
});

test("open() gives a paper's store at once (for copying within a tap) only when it's already loaded", async () => {
  const io = memoryVault();
  const stores = new PaperStores(host, io);
  expect(stores.open("annotations", "k")).toBeNull();
  const pending = stores.acquire("annotations", "k", "a.pdf");
  expect(stores.open("annotations", "k")).toBeNull();
  const store = await pending;
  expect(stores.open("annotations", "k")).toBe(store);
  await stores.release("annotations", "k");
  expect(stores.open("annotations", "k")).toBeNull();
});

/**
 * A vault like Obsidian's, written to through writeFile: createFolder and create throw "already exists", and an
 * existence check answers a moment later (by then another save may have changed the answer).
 */
function obsidianLikeVault(): VaultIO & { files: Map<string, string> } {
  const folders = new Set(["Papers", "Papers/_data"]);
  const files = new Map<string, string>();
  const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 0));
  const ops: VaultOps = {
    hasFile: (p) => files.has(p),
    exists: (p) => later(folders.has(p) || files.has(p)),
    createFolder: (p) => (folders.has(p) || files.has(p) ? Promise.reject(new Error("Folder already exists.")) : (folders.add(p), later(undefined))),
    create: (p, data) => (folders.has(p) || files.has(p) ? Promise.reject(new Error("File already exists.")) : (files.set(p, data), later(undefined))),
    modify: (p, data) => (files.set(p, data), later(undefined)),
  };
  return {
    files,
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/"))),
    read: (path) => Promise.resolve(files.get(path) ?? null),
    write: (path, data) => writeFile(ops, path, data),
  };
}

const highlight = (id: string) => ({ id, ts: 0, kind: "highlight" as const, page: 2, rects: [[1, 2, 3, 4]] as [number, number, number, number][], color: "#ffd400", quote: "x", created: 1, author: "mac-aaaa" });
const stroke = (id: string) => ({ id, ts: 0, page: 1, tool: "pen" as const, color: "#000000", width: 1, opacity: 1, points: [[1, 1, 0.5]] as [number, number, number][], created: 1, author: "mac-aaaa" });

test("leaving a new paper with its annotations and ink unsaved saves both, with no failure reported", async () => {
  const io = obsidianLikeVault();
  const stores = new PaperStores(host, io);
  const failures: string[] = [];
  stores.onWriteError = (e, kind) => failures.push(`${kind}: ${e instanceof Error ? e.message : String(e)}`);
  const annotations = await stores.acquire("annotations", "k", "a.pdf");
  const ink = await stores.acquire("ink", "k", "a.pdf");
  annotations.put(highlight("h1"));
  ink.put(stroke("s1"));
  // Switching to another PDF releases both at once; both write their first file into the paper's new folder.
  await Promise.all([stores.release("annotations", "k"), stores.release("ink", "k")]);
  expect(failures).toEqual([]);
  expect(io.files.get(OWN)).toContain("h1");
  expect(io.files.get("Papers/_data/k/ink.mac-aaaa.md")).toContain("s1");
});

test("a paper opened again while its closing save runs gets the same store, and keeps every record", async () => {
  const io = obsidianLikeVault();
  const stores = new PaperStores(host, io);
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  const closing = stores.release("annotations", "k"); // its view closed: h1 is being saved...
  const again = await stores.acquire("annotations", "k", "a.pdf"); // ...when the paper opens again
  again.put(highlight("h2"));
  await Promise.all([closing, again.flush()]);
  expect(again).toBe(first);
  expect(io.files.get(OWN)).toContain("h1");
  expect(io.files.get(OWN)).toContain("h2");
});

test("a paper whose save keeps failing after its last view closed is still the one store for its file", async () => {
  const io = memoryVault();
  let down = true;
  const flaky: VaultIO = { ...io, write: (p, d) => (down ? Promise.reject(new Error("offline")) : io.write(p, d)) };
  const stores = new PaperStores(host, flaky);
  const failures: string[] = [];
  stores.onWriteError = (e) => failures.push(e instanceof Error ? e.message : String(e));
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  await stores.release("annotations", "k");
  expect(failures).toEqual(["offline"]); // a real failure is still reported
  const again = await stores.acquire("annotations", "k", "a.pdf");
  expect(again).toBe(first);
  down = false;
  await again.flush(); // (also stops the retry timer)
  expect(io.files.get(OWN)).toContain("h1");
});
