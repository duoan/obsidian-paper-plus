import { expect, test } from "vitest";
import { BarPress, ClickGuard, Press } from "../src/annotations/press";

test("a press that stays within 4 px ends as a tap (the mover opens the annotation itself)", () => {
  const p = new Press(100, 100);
  expect(p.move(102, 102)).toBe(false);
  expect(p.end()).toBe("tap");
});

test("moving 4 px or more makes it a drag, and it stays one even if the pointer comes back", () => {
  const p = new Press(100, 100);
  expect(p.move(104, 100)).toBe(true);
  expect(p.move(100, 100)).toBe(true);
  expect(p.end()).toBe("drag");
});

test("the click guard eats the press's own click: within 400 ms, where the press ended, once (iPad may send none)", () => {
  const g = new ClickGuard();
  expect(g.swallows(0, 100, 100)).toBe(false);
  g.arm(1000, 100, 100);
  expect(g.swallows(1200, 102, 101)).toBe(true);
  expect(g.swallows(1250, 100, 100)).toBe(false);
  g.arm(2000, 100, 100);
  expect(g.swallows(2400, 100, 100)).toBe(false);
});

test("a quick tap somewhere else right after tapping a note isn't eaten (it opens what's there)", () => {
  const g = new ClickGuard();
  g.arm(1000, 100, 100);
  expect(g.swallows(1150, 300, 240)).toBe(false);
});

test("a second finger (a pinch) cancels the press: it stops following, and ends as neither tap nor drag", () => {
  const p = new Press(100, 100);
  expect(p.move(120, 100)).toBe(true);
  p.cancel();
  expect(p.move(160, 100)).toBe(false);
  expect(p.end()).toBe("cancel");
});

test("a bar button acts once per press: on lift (iPad sends no click), and the mouse's click after a lift is ignored", () => {
  const b = new BarPress();
  b.down(1);
  expect(b.up(1, 1000)).toBe(true);
  expect(b.click(1010)).toBe(false);
  b.down(2);
  expect(b.up(2, 2000)).toBe(true);
  expect(b.click(5000)).toBe(true); // a later click with no press: the keyboard
});

test("a bar button: a keyboard click acts; a lift without a press on it, or after a cancel, doesn't", () => {
  const b = new BarPress();
  expect(b.click(100)).toBe(true);
  expect(b.up(3, 200)).toBe(false);
  b.down(4);
  b.cancel();
  expect(b.up(4, 300)).toBe(false);
});
