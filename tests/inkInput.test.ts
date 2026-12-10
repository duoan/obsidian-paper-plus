import { expect, test } from "vitest";
import { blocksNativePan, drawsWith, inkWidth, inputPressure, pointerSamples, WIDTH_PRESETS } from "../src/ink/input";

test("drawsWith: mouse and pen draw with an ink tool; fingers never draw; nothing draws without a tool", () => {
  expect(drawsWith("mouse", "pen")).toBe(true);
  expect(drawsWith("pen", "highlighter")).toBe(true);
  expect(drawsWith("pen", "eraser")).toBe(true);
  expect(drawsWith("mouse", "laser")).toBe(true);
  expect(drawsWith("touch", "pen")).toBe(false);
  expect(drawsWith("mouse", null)).toBe(false);
  expect(drawsWith("pen", null)).toBe(false);
});

test("inputPressure: real pen pressure is kept; mouse (and pens reporting 0) get the neutral 0.5", () => {
  expect(inputPressure("pen", 0.73)).toBe(0.73);
  expect(inputPressure("pen", 0)).toBe(0.5);
  expect(inputPressure("mouse", 0.5)).toBe(0.5);
  expect(inputPressure("mouse", 0)).toBe(0.5);
  expect(inputPressure("pen", 1.4)).toBe(1);
});

test("inkWidth maps a preset index to points for each tool", () => {
  expect(WIDTH_PRESETS.pen).toEqual([1, 1.5, 2.5]);
  expect(WIDTH_PRESETS.highlighter).toEqual([6, 10, 16]);
  expect(inkWidth("pen", 0)).toBe(1);
  expect(inkWidth("highlighter", 2)).toBe(16);
  expect(inkWidth("pen", 7)).toBe(1.5); // out of range → middle
});

test("pointerSamples: coalesced samples when there are any, else the event itself (synthetic events, older Safari)", () => {
  const a = { clientX: 1 } as PointerEvent;
  const b = { clientX: 2 } as PointerEvent;
  const withSamples = { clientX: 3, getCoalescedEvents: () => [a, b] } as unknown as PointerEvent;
  const empty = { clientX: 4, getCoalescedEvents: () => [] } as unknown as PointerEvent;
  const missing = { clientX: 5 } as PointerEvent;
  expect(pointerSamples(withSamples)).toEqual([a, b]);
  expect(pointerSamples(empty)).toEqual([empty]);
  expect(pointerSamples(missing)).toEqual([missing]);
});

test("blocksNativePan: a Pencil touch with an ink tool on doesn't scroll; fingers do; nothing scrolls mid-stroke", () => {
  expect(blocksNativePan(["stylus"], true, false)).toBe(true);
  expect(blocksNativePan(["direct"], true, false)).toBe(false);
  expect(blocksNativePan(["stylus"], false, false)).toBe(false);
  expect(blocksNativePan(["direct", "direct"], true, true)).toBe(true);
  expect(blocksNativePan(["stylus", "direct"], true, false)).toBe(false);
});
