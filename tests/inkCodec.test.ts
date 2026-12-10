import { expect, test } from "vitest";
import { decodeInk, encodeInk } from "../src/ink/codec";
import type { Stroke } from "../src/ink/model";

const ctx = { paperKey: "1706.03762", deviceId: "mac-0f7d" };
const stroke = (over: Partial<Stroke>): Stroke => ({
  id: "s1",
  ts: 10,
  page: 2,
  tool: "pen",
  color: "#2ea8e5",
  width: 1.5,
  opacity: 1,
  points: [
    [100.123456, 200.98765, 0.512345],
    [110, 205.5, 0.6],
  ],
  created: 5,
  author: "mac-0f7d",
  ...over,
});

test("round-trips strokes and tombstones, rounding coordinates to 0.01", () => {
  const text = encodeInk([stroke({ id: "b", page: 3, created: 1 }), { id: "dead", ts: 9, deleted: true } as Stroke, stroke({ id: "a", created: 7, tool: "highlighter", opacity: 0.35, width: 10 })], ctx);
  expect(text.startsWith('---\npp-data: ink\npp-key: "1706.03762"\ndevice: mac-0f7d\n---\n')).toBe(true);
  expect(text).toContain("```pp-ink\n");
  const back = decodeInk(text);
  expect(back.map((s) => s.id)).toEqual(["a", "b", "dead"]); // page 2 before page 3, tombstones last
  expect(back[0]).toMatchObject({ tool: "highlighter", opacity: 0.35, width: 10, page: 2 });
  expect(back[0]!.points[0]).toEqual([100.12, 200.99, 0.51]);
  expect(back[2]).toEqual({ id: "dead", ts: 9, deleted: true });
});

test("one stroke per line inside the pp-ink block; anything else is ignored", () => {
  const text = encodeInk([stroke({})], ctx);
  const lines = text.split("\n");
  const start = lines.indexOf("```pp-ink");
  expect(lines[start + 1]!.startsWith('{"id":"s1"')).toBe(true);
  expect(lines[start + 2]).toBe("```");
  const messy = `${text}\nSome note the user typed.\n{"id":"outside","ts":1}\n`;
  expect(decodeInk(messy).map((s) => s.id)).toEqual(["s1"]);
});

test("malformed lines and records without id/ts or points are skipped", () => {
  const text = ["```pp-ink", "{not json", '{"ts":1}', '{"id":"x"}', '{"id":"nopoints","ts":1,"page":1,"tool":"pen"}', JSON.stringify(stroke({ id: "ok" })), "```"].join("\n");
  expect(decodeInk(text).map((s) => s.id)).toEqual(["ok"]);
});
