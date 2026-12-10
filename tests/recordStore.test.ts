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
