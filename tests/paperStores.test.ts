import { expect, test } from "vitest";
import { PaperStores } from "../src/store/paperStores";
import type { VaultIO } from "../src/store/vaultIO";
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
