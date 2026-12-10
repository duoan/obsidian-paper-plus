import { expect, test } from "vitest";
import { isLogFileName, liveRecords, mergeRecords, newId, nextTs, ownLogFileName, type LogRecord } from "../src/store/log";

interface R extends LogRecord {
  v?: string;
}

test("mergeRecords keeps the newest record per id", () => {
  const a: R[] = [{ id: "x", ts: 1, v: "old" }, { id: "y", ts: 5, v: "y" }];
  const b: R[] = [{ id: "x", ts: 2, v: "new" }];
  const merged = mergeRecords([a, b]);
  expect(merged.get("x")?.v).toBe("new");
  expect(merged.get("y")?.v).toBe("y");
});

test("a newer tombstone hides a record; a newer record revives it", () => {
  const rec: R = { id: "x", ts: 1, v: "a" };
  const tomb: R = { id: "x", ts: 2, deleted: true };
  expect(liveRecords(mergeRecords([[rec], [tomb]]))).toEqual([]);
  const revived: R = { id: "x", ts: 3, v: "b" };
  expect(liveRecords(mergeRecords([[rec], [tomb], [revived]]))).toEqual([revived]);
});

test("ties are decided the same way regardless of input order", () => {
  const p: R = { id: "x", ts: 7, v: "p" };
  const q: R = { id: "x", ts: 7, v: "q" };
  expect(mergeRecords([[p], [q]]).get("x")).toEqual(mergeRecords([[q], [p]]).get("x"));
});

test("nextTs never goes backwards, even when a peer's clock is ahead", () => {
  expect(nextTs(undefined, 1000)).toBe(1000);
  expect(nextTs({ ts: 500 }, 1000)).toBe(1000);
  expect(nextTs({ ts: 5000 }, 1000)).toBe(5001);
});

test("newId returns 8 base36 characters", () => {
  const ids = new Set(Array.from({ length: 200 }, () => newId()));
  expect(ids.size).toBe(200);
  for (const id of ids) expect(id).toMatch(/^[0-9a-z]{8}$/);
});

test("log file names include iCloud conflict copies but not other kinds", () => {
  expect(ownLogFileName("annotations", "mac-3f9a")).toBe("annotations.mac-3f9a.md");
  expect(isLogFileName("annotations.mac-3f9a.md", "annotations")).toBe(true);
  expect(isLogFileName("annotations.mac-3f9a 2.md", "annotations")).toBe(true);
  expect(isLogFileName("ink.mac-3f9a.md", "annotations")).toBe(false);
  expect(isLogFileName("annotations.md", "annotations")).toBe(false);
  expect(isLogFileName("annotations.mac-3f9a.md.icloud", "annotations")).toBe(false);
});
