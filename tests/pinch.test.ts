import { expect, test } from "vitest";
import { midpoint, pinchPair, pinchScale } from "../src/reader/pinch";

test("pinchScale: fingers twice as far apart as when the pinch began double the starting scale", () => {
  expect(pinchScale(1.5, [[100, 100], [200, 100]], [[50, 100], [250, 100]])).toBe(3);
});

test("pinchScale: fingers that started on the same spot keep the starting scale (no division by zero)", () => {
  expect(pinchScale(1.5, [[100, 100], [100, 100]], [[0, 0], [300, 0]])).toBe(1.5);
});

test("midpoint: halfway between the two fingers", () => {
  expect(midpoint([[50, 100], [250, 300]])).toEqual([150, 200]);
});

const finger = (x: number, y: number, inside = true) => ({ clientX: x, clientY: y, touchType: "direct", inside });

test("pinchPair: two fingers on the reader pinch", () => {
  expect(pinchPair([finger(10, 20), finger(30, 40)], false)).toEqual([[10, 20], [30, 40]]);
});

test("pinchPair: the Pencil plus a resting palm or finger is not a pinch, and nothing pinches mid-stroke", () => {
  expect(pinchPair([{ clientX: 10, clientY: 20, touchType: "stylus", inside: true }, finger(30, 40)], false)).toBeNull();
  expect(pinchPair([finger(10, 20), finger(30, 40)], true)).toBeNull();
});

test("pinchPair: a thumb resting outside the reader doesn't turn a one-finger scroll into a pinch; three fingers don't pinch", () => {
  expect(pinchPair([finger(10, 20), finger(30, 40, false)], false)).toBeNull();
  expect(pinchPair([finger(10, 20), finger(30, 40), finger(50, 60)], false)).toBeNull();
});
