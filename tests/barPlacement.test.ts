import { expect, test } from "vitest";
import { barShift } from "../src/annotations/barPlacement";

test("a text box's bar that would run off the view's right edge shifts left to fit, with a margin", () => {
  // view 0..800; bar 390 px wide, anchored at a box starting at 600: it would end at 990.
  expect(barShift({ left: 600, width: 390 }, { left: 0, width: 800 })).toBe(-198);
});

test("a bar that fits isn't moved, and a bar wider than the view keeps its left edge in view", () => {
  expect(barShift({ left: 100, width: 390 }, { left: 0, width: 800 })).toBe(0);
  expect(barShift({ left: 50, width: 900 }, { left: 0, width: 800 })).toBe(-42);
});
