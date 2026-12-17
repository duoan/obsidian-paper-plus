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
    read: (p) => (files.has(p) ? later(files.get(p)!) : Promise.reject(new Error("ENOENT"))),
  };
  return {
    files,
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/"))),
    read: (path) => Promise.resolve(files.get(path) ?? null),
    write: (path, data, merge) => writeFile(ops, path, data, merge),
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

/**
 * A vault whose list lags the disk, like Obsidian's while iCloud puts a file back: the file is on disk (read and create
 * see it) before the vault lists it.
 */
function laggingVault(): VaultIO & { disk: Map<string, string>; listed: Set<string> } {
  const folders = new Set(["Papers", "Papers/_data", "Papers/_data/k"]);
  const disk = new Map<string, string>();
  const listed = new Set<string>();
  const ops: VaultOps = {
    hasFile: (p) => listed.has(p),
    exists: (p) => Promise.resolve(folders.has(p) || disk.has(p)),
    createFolder: (p) => (folders.has(p) || disk.has(p) ? Promise.reject(new Error("Folder already exists.")) : (folders.add(p), Promise.resolve())),
    create: (p, data) => (disk.has(p) ? Promise.reject(new Error("File already exists.")) : (disk.set(p, data), Promise.resolve())),
    modify: (p, data) => (disk.set(p, data), Promise.resolve()),
    read: (p) => (disk.has(p) ? Promise.resolve(disk.get(p)!) : Promise.reject(new Error("ENOENT"))),
  };
  return {
    disk,
    listed,
    list: (folder) => Promise.resolve([...listed].filter((p) => p.startsWith(folder + "/"))),
    read: (path) => Promise.resolve(disk.get(path) ?? null),
    write: (path, data, merge) => writeFile(ops, path, data, merge),
  };
}

test("our own file put back on disk after the paper loaded keeps its records when we save, with no failure", async () => {
  const io = laggingVault();
  const stores = new PaperStores(host, io);
  const failures: string[] = [];
  stores.onWriteError = (e) => failures.push(e instanceof Error ? e.message : String(e));
  const store = await stores.acquire("annotations", "k", "a.pdf"); // loads before our file is back: sees nothing
  // iCloud puts our file back (written on this device earlier); the vault hasn't listed it yet.
  const earlier = new PaperStores(host, { list: () => Promise.resolve([]), read: () => Promise.resolve(null), write: (p, d) => (io.disk.set(p, d), Promise.resolve()) });
  const before = await earlier.acquire("annotations", "k", "a.pdf");
  before.put(highlight("h_old"));
  await before.flush();
  store.put(highlight("h_new"));
  await store.flush();
  expect(failures).toEqual([]);
  expect(io.disk.get(OWN)).toContain("h_old");
  expect(io.disk.get(OWN)).toContain("h_new");
  expect(store.all().map((r) => r.id).sort()).toEqual(["h_new", "h_old"]);
});

/** A vault whose writes land only when the test says so, in order. */
function gatedVault() {
  const io = memoryVault();
  const gates: (() => void)[] = [];
  const gated: VaultIO = { ...io, write: (p, d) => new Promise<void>((resolve) => gates.push(() => (io.files.set(p, d), resolve()))) };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { io, gated, tick, land: async () => (await tick(), gates.shift()?.(), await tick()) };
}

test("a paper reopened while its closing save is still being written keeps that store after the save lands", async () => {
  const { gated, land } = gatedVault();
  const stores = new PaperStores(host, gated);
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  const closing = stores.release("annotations", "k");
  const again = await stores.acquire("annotations", "k", "a.pdf"); // opened again before h1 is written
  await land();
  await closing;
  expect(await stores.acquire("annotations", "k", "a.pdf")).toBe(again);
  expect(again).toBe(first);
});

test("a paper closed, reopened, edited and closed again keeps one store until its last save is written", async () => {
  const { io, gated, land, tick } = gatedVault();
  const stores = new PaperStores(host, gated);
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  const close1 = stores.release("annotations", "k"); // writing h1...
  await tick();
  const again = await stores.acquire("annotations", "k", "a.pdf");
  again.put(highlight("h3"));
  const close2 = stores.release("annotations", "k"); // ...and h1 + h3 waits behind it
  await land(); // h1 lands, h1 + h3 not yet
  await close1;
  expect(io.files.get(OWN)).not.toContain("h3");
  const third = await stores.acquire("annotations", "k", "a.pdf");
  expect(third).toBe(first); // not a second store without h3, racing this one to the file
  await land();
  await close2;
  expect(io.files.get(OWN)).toContain("h3");
});

test("a store whose failing save finally works, with no view left, is let go: the next open reads the file", async () => {
  const io = memoryVault();
  let down = true;
  const flaky: VaultIO = { ...io, write: (p, d) => (down ? Promise.reject(new Error("offline")) : io.write(p, d)) };
  const stores = new PaperStores(host, flaky);
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  await stores.release("annotations", "k");
  down = false;
  await first.flush(); // the retry
  expect(stores.open("annotations", "k")).toBeNull();
  const next = await stores.acquire("annotations", "k", "a.pdf");
  expect(next).not.toBe(first);
  expect(next.all().map((r) => r.id)).toEqual(["h1"]);
});

test("a paper whose save still fails says so again when it's reopened, and says when it's saved at last", async () => {
  const io = memoryVault();
  let down = true;
  const flaky: VaultIO = { ...io, write: (p, d) => (down ? Promise.reject(new Error("offline")) : io.write(p, d)) };
  const stores = new PaperStores(host, flaky);
  const said: string[] = [];
  stores.onWriteError = (e, kind, key) => said.push(`failed ${kind} ${key}: ${e instanceof Error ? e.message : String(e)}`);
  stores.onRecovered = (kind, key) => said.push(`saved ${kind} ${key}`);
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  await stores.release("annotations", "k");
  const block = await stores.acquire("annotations", "k"); // the paper note's annotations block, redrawn: no notice
  await stores.release("annotations", "k");
  const again = await stores.acquire("annotations", "k", "a.pdf"); // the PDF opened again while it still fails...
  stores.reportIfFailing("annotations", "k"); // ...which its view reports, or you'd go on annotating unaware
  again.put(highlight("h2"));
  await again.flush().catch(() => undefined); // fails again: no third notice for the same run of failures
  down = false;
  await again.flush();
  await again.flush(); // nothing new: no second "saved"
  expect(said).toEqual(["failed annotations k: offline", "failed annotations k: offline", "saved annotations k"]);
  expect(block).toBe(again);
});

test("our own file listed by the vault before the store ever read it is merged, not replaced, on the first save", async () => {
  const io = laggingVault();
  const stores = new PaperStores(host, io);
  const store = await stores.acquire("annotations", "k", "a.pdf"); // loads before our file is back: sees nothing
  const earlier = new PaperStores(host, { list: () => Promise.resolve([]), read: () => Promise.resolve(null), write: (p, d) => (io.disk.set(p, d), Promise.resolve()) });
  const before = await earlier.acquire("annotations", "k", "a.pdf");
  before.put(highlight("h_old"));
  await before.flush();
  io.listed.add(OWN); // the vault lists it before the store got to read it
  store.put(highlight("h_new"));
  await store.flush();
  expect(io.disk.get(OWN)).toContain("h_old");
  expect(io.disk.get(OWN)).toContain("h_new");
});

test("records found on disk show at once, even when the save that found them fails", async () => {
  const io = laggingVault();
  const stores = new PaperStores(host, io);
  stores.onWriteError = () => undefined;
  const store = await stores.acquire("annotations", "k", "a.pdf");
  const earlier = new PaperStores(host, { list: () => Promise.resolve([]), read: () => Promise.resolve(null), write: (p, d) => (io.disk.set(p, d), Promise.resolve()) });
  const before = await earlier.acquire("annotations", "k", "a.pdf");
  before.put(highlight("h_old"));
  await before.flush();
  const failing: VaultIO = { ...io, write: () => Promise.reject(new Error("disk full")) };
  const s2 = await new PaperStores(host, failing).acquire("annotations", "k", "a.pdf");
  s2.onWriteError = () => undefined;
  s2.put(highlight("h_new"));
  await s2.flush().catch(() => undefined);
  expect(s2.all().map((r) => r.id).sort()).toEqual(["h_new", "h_old"]);
  expect(store).toBeTruthy();
});

test("a save that threw but had landed after all counts as saved once the vault shows our text", async () => {
  const io = memoryVault();
  const landedButThrew: VaultIO = { ...io, write: (p, d) => (io.files.set(p, d), Promise.reject(new Error("timed out"))) };
  const stores = new PaperStores(host, landedButThrew);
  const said: string[] = [];
  stores.onWriteError = () => said.push("failed");
  stores.onRecovered = () => said.push("saved");
  const store = await stores.acquire("annotations", "k", "a.pdf");
  store.put(highlight("h1"));
  await store.flush().catch(() => undefined);
  await stores.fileChanged(OWN); // the vault's echo of the write that did land
  await store.flush(); // the retry: nothing left to write
  expect(said).toEqual(["failed", "saved"]);
  expect(store.retrying).toBe(false);
});

test("a store with a save still to come (a conflict copy folded in as it closed) isn't let go when its save lands", async () => {
  const { io, gated, land, tick } = gatedVault();
  const stores = new PaperStores(host, gated);
  const first = await stores.acquire("annotations", "k", "a.pdf");
  first.put(highlight("h1"));
  const closing = stores.release("annotations", "k");
  await tick();
  const copy = "Papers/_data/k/annotations.mac-aaaa 2.md"; // iCloud's copy of our file, with a record of its own
  const other = new PaperStores(host, { ...io, list: () => Promise.resolve([]) });
  const s = await other.acquire("annotations", "k", "a.pdf");
  s.put(highlight("h2"));
  await s.flush();
  io.files.set(copy, io.files.get(OWN)!);
  io.files.delete(OWN);
  await stores.fileChanged(copy); // folded in: a save of h2 is scheduled
  await land();
  await closing;
  expect(stores.open("annotations", "k")).toBe(first); // not dropped with h2 unsaved
  const done = first.flush();
  await land();
  await done;
  expect(io.files.get(OWN)).toContain("h2");
});
