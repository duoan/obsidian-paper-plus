import { expect, test } from "vitest";
import { imageRectsFromCoords, remapPixels } from "../src/theme/remap";

const BG: [number, number, number] = [30, 30, 30];
const FG: [number, number, number] = [220, 220, 220];
const DARK = { mode: "invert" as const, bg: BG, fg: FG };

test("remapPixels maps white to bg, black to fg, gray in between, and skips image rects", () => {
  // 2x2: white, black / gray 128, white-in-skip-rect; alphas all different
  const data = new Uint8ClampedArray([
    255, 255, 255, 255,   0, 0, 0, 200,
    128, 128, 128, 128,   255, 255, 255, 77,
  ]);
  remapPixels(data, 2, 2, DARK, [{ x: 1, y: 1, w: 1, h: 1 }]);
  expect([...data.slice(0, 3)]).toEqual(BG);
  expect([...data.slice(4, 7)]).toEqual(FG);
  for (const c of data.slice(8, 11)) expect(Math.abs(c - 125)).toBeLessThanOrEqual(2);
  expect([...data.slice(12, 15)]).toEqual([255, 255, 255]);
  expect([data[3], data[7], data[11], data[15]]).toEqual([255, 200, 128, 77]);
});

test("remapPixels keeps the hue of saturated colours", () => {
  const red = new Uint8ClampedArray([255, 0, 0, 255]);
  remapPixels(red, 1, 1, DARK, []);
  expect(red[0]!).toBeGreaterThan(red[1]!);
  expect(red[0]!).toBeGreaterThan(red[2]!);
  // a light blue highlight becomes a darker blue, still blue
  const blue = new Uint8ClampedArray([200, 220, 255, 255]);
  remapPixels(blue, 1, 1, DARK, []);
  expect(blue[2]!).toBeGreaterThan(blue[0]!);
  expect(blue[2]!).toBeLessThan(200);
});

test("remapPixels tint: each channel runs from the ink (0) to the paper (255), so colours stay colours and images are skipped", () => {
  const paper: [number, number, number] = [244, 236, 216];
  const ink: [number, number, number] = [91, 70, 54];
  const data = new Uint8ClampedArray([
    255, 255, 255, 255,   0, 0, 0, 200,
    255, 0, 0, 255,       255, 255, 255, 77,
  ]);
  remapPixels(data, 2, 2, { mode: "tint", bg: paper, fg: ink }, [{ x: 1, y: 1, w: 1, h: 1 }]);
  expect([...data.slice(0, 3)]).toEqual(paper);
  expect([...data.slice(4, 7)]).toEqual(ink);
  expect([...data.slice(8, 11)]).toEqual([244, 70, 54]); // red stays red, on the paper's terms
  expect([...data.slice(12, 15)]).toEqual([255, 255, 255]);
  expect([data[3], data[7], data[11], data[15]]).toEqual([255, 200, 255, 77]);
});

test("imageRectsFromCoords turns pdf.js parallelograms into padded, clamped pixel boxes", () => {
  expect(imageRectsFromCoords([0.1, 0.2, 0.1, 0.4, 0.5, 0.2], 1000, 1000)).toEqual([{ x: 99, y: 199, w: 402, h: 202 }]);
  expect(imageRectsFromCoords([0, 0, 0, 1, 1, 0], 10, 10)).toEqual([{ x: 0, y: 0, w: 10, h: 10 }]);
  expect(imageRectsFromCoords([], 10, 10)).toEqual([]);
});
