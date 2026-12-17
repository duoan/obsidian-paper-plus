import { expect, test } from "vitest";
import type { LogRecord } from "../src/store/log";
import { RecordStore } from "../src/store/recordStore";
import type { VaultIO } from "../src/store/vaultIO";
import { decodeInk, encodeInk } from "../src/ink/codec";
import type { Stroke } from "../src/ink/model";

interface Rec extends LogRecord {
  v?: string;
}

const codec = {
  encode: (records: Rec[]) => JSON.stringify([...records].sort((a, b) => a.id.localeCompare(b.id))),
  decode: (text: string) => JSON.parse(text) as Rec[],
};

function memoryVault(): VaultIO & { files: Map<string, string>; writes: string[] } {
  const files = new Map<string, string>();
  const writes: string[] = [];
  return {
    files,
    writes,
    list: (folder) => Promise.resolve([...files.keys()].filter((p) => p.startsWith(folder + "/") && !p.slice(folder.length + 1).includes("/"))),
    read: (path) => Promise.resolve(files.get(path) ?? null),
    write: (path, data) => {
      writes.push(path);
      files.set(path, data);
      return Promise.resolve();
    },
  };
}

const FOLDER = "Papers/_data/1706.03762";
/** No automatic saves: tests write with flush(). */
const manual = { set: () => 0, clear: () => undefined };
const store = (io: VaultIO, device: string) => new RecordStore<Rec>(io, FOLDER, "annotations", device, codec, 400, manual);

test("two devices see each other's records, edits and deletions", async () => {
  const io = memoryVault();
  const a = store(io, "mac-aaaa");
  const b = store(io, "ipad-bbbb");
  await a.load();
  a.put({ id: "h1", ts: 0, v: "from mac" });
  await a.flush();

  await b.load();
  expect(b.all().map((r) => r.v)).toEqual(["from mac"]);
  b.put({ ...b.get("h1")!, v: "edited on ipad" });
  await b.flush();
  expect(io.files.has(`${FOLDER}/annotations.ipad-bbbb.md`)).toBe(true);

  await a.reloadFrom(`${FOLDER}/annotations.ipad-bbbb.md`);
  expect(a.all().map((r) => r.v)).toEqual(["edited on ipad"]);

  b.remove("h1");
  await b.flush();
  await a.reloadFrom(`${FOLDER}/annotations.ipad-bbbb.md`);
  expect(a.all()).toEqual([]);
  expect(a.get("h1")).toBeUndefined();
});

test("a device never writes another device's file", async () => {
  const io = memoryVault();
  const a = store(io, "mac-aaaa");
  await a.load();
  a.put({ id: "h1", ts: 0 });
  await a.flush();
  const b = store(io, "ipad-bbbb");
  await b.load();
  b.put({ ...b.get("h1")!, v: "x" });
  b.remove("h1");
  await b.flush();
  expect(new Set(io.writes)).toEqual(new Set([`${FOLDER}/annotations.mac-aaaa.md`, `${FOLDER}/annotations.ipad-bbbb.md`]));
  expect(io.writes.filter((p) => p.endsWith("mac-aaaa.md"))).toHaveLength(1);
});

test("records in an iCloud conflict copy are visible and survive our next save", async () => {
  const io = memoryVault();
  io.files.set(`${FOLDER}/annotations.mac-aaaa.md`, codec.encode([{ id: "h1", ts: 1, v: "kept" }]));
  io.files.set(`${FOLDER}/annotations.mac-aaaa 2.md`, codec.encode([{ id: "h2", ts: 2, v: "from conflict copy" }]));
  io.files.set(`${FOLDER}/ink.mac-aaaa.md`, codec.encode([{ id: "ink", ts: 3 }]));
  const a = store(io, "mac-aaaa");
  await a.load();
  expect(a.all().map((r) => r.id).sort()).toEqual(["h1", "h2"]);
  a.put({ id: "h3", ts: 0 });
  await a.flush();
  const again = store(io, "mac-aaaa");
  await again.load();
  expect(again.all().map((r) => r.id).sort()).toEqual(["h1", "h2", "h3"]);
});

test("flush writes once for many puts and skips unchanged content", async () => {
  const io = memoryVault();
  const a = store(io, "mac-aaaa");
  await a.load();
  for (let i = 0; i < 5; i++) a.put({ id: `h${i}`, ts: 0 });
  await a.flush();
  await a.flush();
  expect(io.writes).toHaveLength(1);
});

test("put stamps a ts newer than the record it replaces", async () => {
  const io = memoryVault();
  io.files.set(`${FOLDER}/annotations.ipad-bbbb.md`, codec.encode([{ id: "h1", ts: Date.now() + 60_000, v: "future clock" }]));
  const a = store(io, "mac-aaaa");
  await a.load();
  const saved = a.put({ ...a.get("h1")!, v: "mine" });
  expect(saved.ts).toBeGreaterThan(Date.now() + 59_000);
  expect(a.get("h1")?.v).toBe("mine");
});

test("deleting a peer file drops its records unless we have newer versions", async () => {
  const io = memoryVault();
  io.files.set(`${FOLDER}/annotations.ipad-bbbb.md`, codec.encode([{ id: "p1", ts: 1 }, { id: "p2", ts: 1 }]));
  const a = store(io, "mac-aaaa");
  await a.load();
  a.put({ ...a.get("p2")!, v: "edited here" });
  io.files.delete(`${FOLDER}/annotations.ipad-bbbb.md`);
  await a.reloadFrom(`${FOLDER}/annotations.ipad-bbbb.md`);
  expect(a.all().map((r) => r.id)).toEqual(["p2"]);
});

test("change listeners fire on put, remove and reload; unrelated paths are ignored", async () => {
  const io = memoryVault();
  const a = store(io, "mac-aaaa");
  await a.load();
  let calls = 0;
  const off = a.onChange(() => calls++);
  a.put({ id: "h1", ts: 0 });
  a.remove("h1");
  expect(calls).toBe(2);
  expect(await a.reloadFrom("Papers/_data/other/annotations.x-0000.md")).toBe(false);
  expect(await a.reloadFrom(`${FOLDER}/ink.x-0000.md`)).toBe(false);
  off();
  a.put({ id: "h2", ts: 0 });
  expect(calls).toBe(2);
});

test("renaming a peer file (e.g. a resolved conflict copy) keeps its records", async () => {
  const io = memoryVault();
  const from = `${FOLDER}/annotations.ipad-bbbb 2.md`;
  const to = `${FOLDER}/annotations.ipad-bbbb.md`;
  io.files.set(from, codec.encode([{ id: "c1", ts: 5 }]));
  const a = store(io, "mac-aaaa");
  await a.load();
  io.files.set(to, io.files.get(from)!);
  io.files.delete(from);
  await a.reloadFrom(from);
  await a.reloadFrom(to);
  expect(a.all().map((r) => r.id)).toEqual(["c1"]);
});

test("a file moved out of the paper's folder takes its records with it", async () => {
  const io = memoryVault();
  const peer = `${FOLDER}/annotations.ipad-bbbb.md`;
  io.files.set(peer, codec.encode([{ id: "m1", ts: 5 }]));
  const a = store(io, "mac-aaaa");
  await a.load();
  io.files.set("Archive/annotations.ipad-bbbb.md", io.files.get(peer)!);
  io.files.delete(peer);
  await a.reloadFrom(peer);
  expect(await a.reloadFrom("Archive/annotations.ipad-bbbb.md")).toBe(false);
  expect(a.all()).toEqual([]);
});

test("erasing another device's ink stroke sticks after sync; the older copy can't bring it back", async () => {
  const io = memoryVault();
  const inkStore = (device: string) =>
    new RecordStore<Stroke>(io, FOLDER, "ink", device, { encode: (r) => encodeInk(r, { paperKey: "1706.03762", deviceId: device }), decode: decodeInk }, 400, manual);
  const a = inkStore("mac-aaaa");
  await a.load();
  a.put({ id: "s1", ts: 0, page: 1, tool: "pen", color: "#000", width: 1.5, opacity: 1, points: [[1, 2, 0.5]], created: 1, author: "mac-aaaa" });
  await a.flush();
  const b = inkStore("ipad-bbbb");
  await b.load();
  b.remove("s1");
  await b.flush();
  expect(io.files.get(`${FOLDER}/ink.ipad-bbbb.md`)).toContain('"deleted":true');
  await a.reloadFrom(`${FOLDER}/ink.ipad-bbbb.md`);
  expect(a.all()).toEqual([]);
  // A re-saves its own (older) version of s1; B's tombstone is newer and still wins.
  await a.reloadFrom(`${FOLDER}/ink.mac-aaaa.md`);
  await b.reloadFrom(`${FOLDER}/ink.mac-aaaa.md`);
  expect(b.all()).toEqual([]);
});

const ids = (io: { files: Map<string, string> }, device = "mac-aaaa") =>
  codec.decode(io.files.get(`${FOLDER}/annotations.${device}.md`) ?? "[]").map((r) => r.id).sort();

test("a failed write doesn't stop saving: the same text is retried and later changes are written", async () => {
  const io = memoryVault();
  let failures = 1;
  const retries: Array<() => void> = [];
  const timers = { set: (cb: () => void) => (retries.push(cb), retries.length), clear: () => undefined };
  const flaky: VaultIO = { ...io, write: (p, d) => (failures-- > 0 ? Promise.reject(new Error("disk full")) : io.write(p, d)) };
  const errors: unknown[] = [];
  const a = new RecordStore<Rec>(flaky, FOLDER, "annotations", "mac-aaaa", codec, 400, timers);
  a.onWriteError = (e) => errors.push(e);
  await a.load();
  a.put({ id: "h1", ts: 0 });
  retries.length = 0; // the debounce timer; we flush by hand
  await expect(a.flush()).rejects.toThrow("disk full");
  expect(errors).toHaveLength(1);
  expect(retries).toHaveLength(1); // a retry is scheduled on its own
  retries[0]?.();
  await a.flush();
  expect(ids(io)).toEqual(["h1"]);
  a.put({ id: "h2", ts: 0 });
  await a.flush();
  expect(ids(io)).toEqual(["h1", "h2"]);
});

test("our own file overwritten from outside with an older version is rewritten with our records", async () => {
  const io = memoryVault();
  const a = store(io, "mac-aaaa");
  await a.load();
  const h1 = a.put({ id: "h1", ts: 0 });
  a.put({ id: "h2", ts: 0 });
  await a.flush();
  io.files.set(a.ownPath, codec.encode([h1])); // a restore, or a sync that kept an older copy
  await a.reloadFrom(a.ownPath);
  expect(a.all().map((r) => r.id).sort()).toEqual(["h1", "h2"]);
  await a.flush();
  const again = store(io, "mac-aaaa");
  await again.load();
  expect(again.all().map((r) => r.id).sort()).toEqual(["h1", "h2"]);
});

test("a conflict copy of our own file is folded into it, so deleting the copy loses nothing", async () => {
  const io = memoryVault();
  const copy = `${FOLDER}/annotations.mac-aaaa 2.md`;
  io.files.set(`${FOLDER}/annotations.mac-aaaa.md`, codec.encode([{ id: "h1", ts: 1 }]));
  io.files.set(copy, codec.encode([{ id: "h2", ts: 2 }]));
  const a = store(io, "mac-aaaa");
  await a.load();
  await a.flush();
  expect(ids(io)).toEqual(["h1", "h2"]);
  io.files.delete(copy);
  await a.reloadFrom(copy);
  expect(a.all().map((r) => r.id).sort()).toEqual(["h1", "h2"]);
  const again = store(io, "mac-aaaa");
  await again.load();
  expect(again.all().map((r) => r.id).sort()).toEqual(["h1", "h2"]);
});

test("a conflict copy that arrives later is folded in too; another device's copies stay theirs", async () => {
  const io = memoryVault();
  const a = store(io, "mac-aaaa");
  await a.load();
  io.files.set(`${FOLDER}/annotations.mac-aaaa 3.md`, codec.encode([{ id: "late", ts: 5 }]));
  io.files.set(`${FOLDER}/annotations.ipad-bbbb 2.md`, codec.encode([{ id: "peer", ts: 5 }]));
  await a.reloadFrom(`${FOLDER}/annotations.mac-aaaa 3.md`);
  await a.reloadFrom(`${FOLDER}/annotations.ipad-bbbb 2.md`);
  await a.flush();
  expect(ids(io)).toEqual(["late"]);
  expect(a.all().map((r) => r.id).sort()).toEqual(["late", "peer"]);
});

test("an unreadable peer file is skipped; an unreadable own file fails the load", async () => {
  const io = memoryVault();
  io.files.set(`${FOLDER}/annotations.mac-aaaa.md`, codec.encode([{ id: "h1", ts: 1 }]));
  io.files.set(`${FOLDER}/annotations.ipad-bbbb.md`, codec.encode([{ id: "h2", ts: 2 }]));
  const evicted = (match: string): VaultIO => ({ ...io, read: (p) => (p.includes(match) ? Promise.reject(new Error("not downloaded")) : io.read(p)) });
  const a = store(evicted("ipad-bbbb"), "mac-aaaa");
  await a.load();
  expect(a.all().map((r) => r.id)).toEqual(["h1"]);
  await expect(a.reloadFrom(`${FOLDER}/annotations.ipad-bbbb.md`)).resolves.toBe(true);
  const b = store(evicted("mac-aaaa"), "mac-aaaa");
  await expect(b.load()).rejects.toThrow("not downloaded");
});

test("a paper opened and closed without annotating leaves no file behind", async () => {
  const io = memoryVault();
  const s = store(io, "mac-aaaa");
  await s.load();
  await s.flush();
  expect(io.writes).toEqual([]);
  s.put({ id: "a", ts: 0, v: "x" });
  s.remove("a");
  await s.flush();
  expect(io.writes).toEqual([`${FOLDER}/annotations.mac-aaaa.md`]);
});

test("a store let go as the plugin unloads makes its last save, then schedules nothing: no retry from an unloaded plugin", async () => {
  const io = memoryVault();
  let down = true;
  const flaky: VaultIO = { ...io, write: (p, d) => (down ? Promise.reject(new Error("offline")) : io.write(p, d)) };
  const pending = new Map<number, () => void>();
  let next = 0;
  const timers = { set: (cb: () => void) => (pending.set(++next, cb), next), clear: (id: number | undefined) => void pending.delete(id ?? -1) };
  const s = new RecordStore<Rec>(flaky, FOLDER, "annotations", "mac-aaaa", codec, 400, timers);
  s.onWriteError = () => undefined;
  await s.load();
  s.put({ id: "a", ts: 0, v: "older" });
  const last = s.flush(); // the plugin's last save as it unloads...
  s.dispose(); // ...and then it lets go of its stores
  await last.catch(() => undefined);
  expect(pending.size).toBe(0); // the failed last save scheduled no retry
  down = false;
  s.put({ id: "b", ts: 0, v: "after" }); // nothing should come of this either
  for (const cb of pending.values()) cb();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(io.files.size).toBe(0); // nothing from this store is written after it was let go
});
