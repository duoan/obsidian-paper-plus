import { expect, test } from "vitest";
import type { Annotation } from "../src/annotations/model";
import type { Stroke } from "../src/ink/model";
import { PaperRecords, StoreLoadError } from "../src/store/paperRecords";
import { PaperStores } from "../src/store/paperStores";
import type { VaultIO } from "../src/store/vaultIO";
import { DEFAULT_SETTINGS } from "../src/settings";
import { S } from "../src/strings";

const host = { settings: { ...DEFAULT_SETTINGS }, deviceId: "mac-aaaa" };

/** An in-memory vault whose folders can't be listed until `open()`: a paper's stores load only then (slow iCloud). */
function slowVault(): { io: VaultIO; files: Map<string, string>; open: () => void } {
  const files = new Map<string, string>();
  let open!: () => void;
  const gate = new Promise<void>((resolve) => (open = resolve));
  const io: VaultIO = {
    list: async (folder) => {
      await gate;
      return [...files.keys()].filter((p) => p.startsWith(folder + "/"));
    },
    read: (path) => Promise.resolve(files.get(path) ?? null),
    write: (path, data) => (files.set(path, data), Promise.resolve()),
  };
  return { io, files, open };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

/** Let pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const stroke = (id: string): Stroke => ({ id, ts: 0, page: 1, tool: "pen", color: "#000000", width: 2, opacity: 1, points: [[10, 20, 0.5], [30, 40, 0.5]], created: 1, author: "mac-aaaa" });
const area = (id: string): Annotation => ({ id, ts: 0, kind: "image", page: 1, rects: [[1, 2, 3, 4]], color: "#2ea8e5", created: 1, author: "mac-aaaa" });
const highlight = (id: string): Annotation => ({ id, ts: 0, kind: "highlight", page: 2, rects: [[1, 2, 3, 4]], color: "#ffd400", quote: "x", created: 1, author: "mac-aaaa" });

/** The ids saved on disk for a paper: read back by a fresh registry, as on the next launch. */
async function savedIds(files: Map<string, string>, kind: "annotations" | "ink", key: string): Promise<string[]> {
  const io: VaultIO = {
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/"))),
    read: (path) => Promise.resolve(files.get(path) ?? null),
    write: () => Promise.reject(new Error("read only")),
  };
  const store = await new PaperStores(host, io).acquire(kind, key);
  return store.all().map((r) => r.id).sort();
}

test("marks made while a paper's stores load (a stroke, an area, a highlight) show at once and are saved once they have loaded", async () => {
  const { io, files, open } = slowVault();
  const stores = new PaperStores(host, io);
  let redraws = 0;
  const ink = new PaperRecords(stores, "ink", () => redraws++);
  const annotations = new PaperRecords(stores, "annotations", () => redraws++);
  const key = deferred<string>();
  const inkOpened = ink.open(key.promise, "a.pdf");
  const annotationsOpened = annotations.open(key.promise, "a.pdf");

  // The PDF shows before its key is known and its stores have loaded: marks made now are kept, and shown.
  ink.records?.put(stroke("s1"));
  annotations.records?.put(area("a1"));
  annotations.records?.put(highlight("h1"));
  expect(redraws).toBe(3);
  expect(ink.records?.all().map((s) => s.id)).toEqual(["s1"]);
  expect(annotations.records?.get("a1")?.kind).toBe("image");
  expect(annotations.store).toBeNull();

  key.resolve("k");
  open();
  const opened = await annotationsOpened;
  await inkOpened;
  expect(opened?.saved.map((a) => a.id)).toEqual(["a1", "h1"]);
  expect(annotations.records).toBe(annotations.store);
  expect(annotations.key).toBe("k");
  expect(ink.store?.get("s1")).toBeDefined();

  await stores.flushAll();
  expect(await savedIds(files, "ink", "k")).toEqual(["s1"]);
  expect(await savedIds(files, "annotations", "k")).toEqual(["a1", "h1"]);
});

test("a mark undone or changed while loading is saved as it ended up", async () => {
  const { io, files, open } = slowVault();
  const stores = new PaperStores(host, io);
  const annotations = new PaperRecords(stores, "annotations", () => undefined);
  const opened = annotations.open(Promise.resolve("k"), "a.pdf");
  annotations.records?.put(highlight("h1"));
  annotations.records?.put(area("a1"));
  annotations.records?.remove("h1"); // undone
  annotations.records?.put({ ...area("a1"), comment: "typed while loading" });
  open();
  await opened;
  await stores.flushAll();
  expect(await savedIds(files, "annotations", "k")).toEqual(["a1"]);
  expect(annotations.store?.get("a1")?.comment).toBe("typed while loading");
});

test("closed before its stores have loaded: marks made meanwhile are still saved under the paper's key, and the store let go", async () => {
  const { io, files, open } = slowVault();
  const stores = new PaperStores(host, io);
  const ink = new PaperRecords(stores, "ink", () => undefined);
  const key = deferred<string>();
  const opened = ink.open(key.promise, "a.pdf");
  ink.records?.put(stroke("s1"));

  let closed = false;
  const closing = ink.close().then(() => (closed = true));
  await settle();
  // The key is read from the PDF, which goes once the view has closed: closing waits for it (milliseconds).
  expect(closed).toBe(false);
  expect(ink.records).toBeNull();
  key.resolve("k");
  await closing;

  open(); // the store loads after the view has moved on
  await expect(opened).resolves.toBeNull();
  expect(stores.open("ink", "k")).toBeNull();
  expect(await savedIds(files, "ink", "k")).toEqual(["s1"]);
});

test("switched to another paper while loading: marks made meanwhile go to the first paper, not the second", async () => {
  const { io, files, open } = slowVault();
  const stores = new PaperStores(host, io);
  const ink = new PaperRecords(stores, "ink", () => undefined);
  const first = ink.open(Promise.resolve("first"), "first.pdf");
  ink.records?.put(stroke("s1"));
  const second = ink.open(Promise.resolve("second"), "second.pdf");
  ink.records?.put(stroke("s2"));
  open();
  await expect(first).resolves.toBeNull();
  await second;
  await stores.flushAll();
  expect(await savedIds(files, "ink", "first")).toEqual(["s1"]);
  expect(await savedIds(files, "ink", "second")).toEqual(["s2"]);
});

test("closing with no marks waiting doesn't wait for the paper's key", async () => {
  const stores = new PaperStores(host, slowVault().io);
  const ink = new PaperRecords(stores, "ink", () => undefined);
  void ink.open(new Promise<string>(() => undefined), "a.pdf"); // never identified
  let closed = false;
  void ink.close().then(() => (closed = true));
  await settle();
  expect(closed).toBe(true);
});

test("a store that can't be read: opening fails, says how many marks made meanwhile weren't saved, and drops them", async () => {
  const files = new Map([["Papers/_data/k/annotations.mac-aaaa.md", "not downloaded"]]);
  const io: VaultIO = {
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/"))),
    read: () => Promise.reject(new Error("offline")),
    write: () => Promise.resolve(),
  };
  let redraws = 0;
  const annotations = new PaperRecords(new PaperStores(host, io), "annotations", () => redraws++);
  const opened = annotations.open(Promise.resolve("k"), "a.pdf");
  annotations.records?.put(highlight("h1"));
  annotations.records?.put(area("a1"));
  const error: unknown = await opened.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(StoreLoadError);
  expect(error).toMatchObject({ message: "offline", unsaved: 2 });
  expect(annotations.records).toBeNull();
  expect(redraws).toBe(3); // two marks, then gone from the page
});

test("the notice for a store that can't be read names what and whose, and how many marks made while opening were lost", () => {
  expect(S.dataUnreadable("annotations", "Attention", "offline")).toBe(
    'Paper+ couldn\'t read the annotations of "Attention" (offline). If the vault is still syncing, reopen the PDF in a moment.',
  );
  expect(S.dataUnreadable("ink", "Attention", "offline")).toMatch(/^Paper\+ couldn't read the ink of "Attention" \(offline\)\. If/);
  expect(S.dataUnreadable("annotations and ink", "Attention", "offline", 1)).toContain(
    'the annotations and ink of "Attention" (offline). The mark you made while it was opening couldn\'t be saved. If',
  );
  expect(S.dataUnreadable("annotations", "Attention", "offline", 3)).toContain("(offline). The 3 marks you made while it was opening couldn't be saved. If");
});

test("a store that can't be read: edits still open (a text box being written) are put first, so the notice counts them", async () => {
  const files = new Map([["Papers/_data/k/annotations.mac-aaaa.md", "not downloaded"]]);
  const io: VaultIO = {
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/"))),
    read: () => Promise.reject(new Error("offline")),
    write: () => Promise.resolve(),
  };
  let box: Annotation | null = { id: "t1", ts: 0, kind: "text", page: 1, rects: [[1, 2, 3, 4]], color: "#ff6666", comment: "half written", created: 1, author: "mac-aaaa" };
  const annotations: PaperRecords<"annotations"> = new PaperRecords(new PaperStores(host, io), "annotations", () => undefined, () => {
    if (box) annotations.records?.put(box); // the text box editor finishing
    box = null;
  });
  const opened = annotations.open(Promise.resolve("k"), "a.pdf");
  annotations.records?.put(highlight("h1"));
  const error: unknown = await opened.catch((e: unknown) => e);
  expect(box).toBeNull();
  expect(error).toMatchObject({ unsaved: 2 });
  expect(annotations.records).toBeNull();
});

test("a store that can't be read after the view moved on: its edits were finished on closing, nothing more is asked of it", async () => {
  const io: VaultIO = { list: () => Promise.reject(new Error("offline")), read: () => Promise.resolve(null), write: () => Promise.resolve() };
  let finished = 0;
  const ink = new PaperRecords(new PaperStores(host, io), "ink", () => undefined, () => finished++);
  const opened = ink.open(Promise.resolve("k"), "a.pdf");
  ink.records?.put(stroke("s1"));
  await ink.close();
  await expect(opened).rejects.toMatchObject({ unsaved: 1 });
  expect(finished).toBe(0);
});

test("mayArrive: a jump waits for loading only for marks not here yet (a saved one); a mark made while loading is here", async () => {
  const { io, open } = slowVault();
  const annotations = new PaperRecords(new PaperStores(host, io), "annotations", () => undefined);
  expect(annotations.mayArrive("saved1")).toBe(true); // nothing open yet: a link to a saved mark waits
  const opened = annotations.open(Promise.resolve("k"), "a.pdf");
  annotations.records?.put(highlight("h1"));
  expect(annotations.mayArrive("h1")).toBe(false);
  expect(annotations.mayArrive("saved1")).toBe(true);
  open();
  await opened;
  expect(annotations.mayArrive("saved1")).toBe(false); // loaded: what isn't there won't come
});

test("undo and redo across loading: a mark made while loading, undone after, stays gone; one undone while loading, redone after, is saved", async () => {
  const { io, files, open } = slowVault();
  const stores = new PaperStores(host, io);
  const annotations = new PaperRecords(stores, "annotations", () => undefined);
  const opened = annotations.open(Promise.resolve("k"), "a.pdf");
  // Undo steps hold the records as they were made, as the view's edit history does.
  const kept = annotations.records!.put(highlight("h1"));
  const undone = annotations.records!.put(area("a1"));
  annotations.records!.remove(undone.id); // undo while loading
  open();
  await opened;
  expect(annotations.store?.all().map((a) => a.id)).toEqual(["h1"]);
  annotations.records!.remove(kept.id); // undo after loading
  annotations.records!.put(undone); // redo after loading
  await stores.flushAll();
  expect(await savedIds(files, "annotations", "k")).toEqual(["a1"]);
  annotations.records!.put(kept); // redo again: back, newer than its removal
  await stores.flushAll();
  expect(await savedIds(files, "annotations", "k")).toEqual(["a1", "h1"]);
});
