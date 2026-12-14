import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { isHoverPointer, LongPress, pressPreviews, SWALLOW_CLICK_MS } from "../src/citations/longPress";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function press(): { lp: LongPress<string>; seen: string[] } {
  const seen: string[] = [];
  return { lp: new LongPress<string>((t) => seen.push(t)), seen };
}

test("holding still for 500 ms previews", () => {
  const { lp, seen } = press();
  lp.down(1, 0, 0, "a");
  vi.advanceTimersByTime(499);
  expect(seen).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(seen).toEqual(["a"]);
});

test("lifting before 500 ms is a tap", () => {
  const { lp, seen } = press();
  lp.down(1, 0, 0, "a");
  vi.advanceTimersByTime(300);
  lp.up(1);
  vi.advanceTimersByTime(500);
  expect(seen).toEqual([]);
  expect(lp.swallowsClick()).toBe(false);
});

test("moving past 10 px is a scroll", () => {
  const { lp, seen } = press();
  lp.down(1, 0, 0, "a");
  lp.move(1, 0, 11);
  vi.advanceTimersByTime(600);
  expect(seen).toEqual([]);
  lp.down(2, 0, 0, "b");
  lp.move(2, 6, 8);
  vi.advanceTimersByTime(600);
  expect(seen).toEqual(["b"]);
});

test("a second pointer cancels", () => {
  const { lp, seen } = press();
  lp.down(1, 0, 0, "a");
  lp.down(2, 50, 50, "a");
  vi.advanceTimersByTime(600);
  expect(seen).toEqual([]);
});

test("the long press's own click is swallowed, once", () => {
  const { lp } = press();
  lp.down(1, 0, 0, "a");
  vi.advanceTimersByTime(500);
  lp.up(1);
  expect(lp.swallowsClick()).toBe(true);
  expect(lp.swallowsClick()).toBe(false);
});

test("the swallow expires", () => {
  const { lp } = press();
  lp.down(1, 0, 0, "a");
  vi.advanceTimersByTime(500);
  lp.up(1);
  vi.advanceTimersByTime(SWALLOW_CLICK_MS + 1);
  expect(lp.swallowsClick()).toBe(false);
});

test("a new press clears the swallow", () => {
  const { lp } = press();
  lp.down(1, 0, 0, "a");
  vi.advanceTimersByTime(500);
  lp.up(1);
  lp.down(3, 0, 0, "a");
  lp.up(3);
  expect(lp.swallowsClick()).toBe(false);
});

test("cancel stops a pending press", () => {
  const { lp, seen } = press();
  lp.down(1, 0, 0, "a");
  lp.cancel();
  vi.advanceTimersByTime(600);
  expect(seen).toEqual([]);
});

test("pressPreviews: a finger always, a pen unless an ink tool is on, never a mouse", () => {
  expect(pressPreviews("touch", false)).toBe(true);
  expect(pressPreviews("touch", true)).toBe(true);
  expect(pressPreviews("pen", false)).toBe(true);
  expect(pressPreviews("pen", true)).toBe(false);
  expect(pressPreviews("mouse", false)).toBe(false);
});

test("isHoverPointer: only a mouse hovers", () => {
  expect(isHoverPointer("mouse")).toBe(true);
  expect(isHoverPointer("touch")).toBe(false);
  expect(isHoverPointer("pen")).toBe(false);
});
