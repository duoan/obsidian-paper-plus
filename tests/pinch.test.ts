import { expect, test } from "vitest";
import { midpoint, pinchScale } from "../src/reader/pinch";

test("pinchScale: fingers twice as far apart as when the pinch began double the starting scale", () => {
  expect(pinchScale(1.5, [[100, 100], [200, 100]], [[50, 100], [250, 100]])).toBe(3);
});

test("pinchScale: fingers that started on the same spot keep the starting scale (no division by zero)", () => {
  expect(pinchScale(1.5, [[100, 100], [100, 100]], [[0, 0], [300, 0]])).toBe(1.5);
});

test("midpoint: halfway between the two fingers", () => {
  expect(midpoint([[50, 100], [250, 300]])).toEqual([150, 200]);
});
