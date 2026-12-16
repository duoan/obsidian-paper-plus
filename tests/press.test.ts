import { expect, test } from "vitest";
import { ClickGuard, Press } from "../src/annotations/press";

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

test("the click guard eats clicks for 400 ms after a press ends, and none after (iPad may send no click at all)", () => {
  const g = new ClickGuard();
  expect(g.swallows(0)).toBe(false);
  g.arm(1000);
  expect(g.swallows(1200)).toBe(true);
  expect(g.swallows(1400)).toBe(false);
});

test("a second finger (a pinch) cancels the press: it stops following, and ends as neither tap nor drag", () => {
  const p = new Press(100, 100);
  expect(p.move(120, 100)).toBe(true);
  p.cancel();
  expect(p.move(160, 100)).toBe(false);
  expect(p.end()).toBe("cancel");
});
