import { expect, test } from "vitest";
import { boundsOf, freeTextStream, hexToRgb, highlightStream, inkStream, pdfDate, quadPoints, squareStream, tint, underlineStream, wrapText } from "../src/export/appearance";
import { strokeOutline, strokeOutlinePath } from "../src/ink/geometry";
import type { Stroke } from "../src/ink/model";

const base = { id: "s", ts: 1, created: 1, author: "a", page: 1, color: "#000", opacity: 1 };
const pen: Stroke = { ...base, tool: "pen", width: 2, points: [[10, 10, 0.3], [20, 15, 0.6], [30, 12, 0.9], [40, 20, 0.5]] };
const dot: Stroke = { ...base, tool: "pen", width: 4, points: [[5, 5, 0.5]] };

test("hexToRgb: 6- and 3-digit hex to 0–1 with 3 decimals; anything else is black", () => {
  expect(hexToRgb("#ffd400")).toEqual([1, 0.831, 0]);
  expect(hexToRgb("#fff")).toEqual([1, 1, 1]);
  expect(hexToRgb("nope")).toEqual([0, 0, 0]);
});

test("quadPoints: upper-left, upper-right, lower-left, lower-right per rect", () => {
  expect(quadPoints([[10, 20, 110, 32]])).toEqual([10, 32, 110, 32, 10, 20, 110, 20]);
  expect(quadPoints([[10, 20, 110, 32], [10, 5, 50, 17]])).toHaveLength(16);
});

test("boundsOf: the union of rects, grown by pad", () => {
  expect(boundsOf([[10, 20, 110, 32], [5, 5, 50, 17]], 1)).toEqual([4, 4, 111, 33]);
  expect(boundsOf([[10, 20, 110, 32]])).toEqual([10, 20, 110, 32]);
});

test("highlightStream: one filled rect per line box, through the GS0 graphics state", () => {
  expect(highlightStream([[10, 20, 110, 32]], [1, 0.831, 0])).toBe("/GS0 gs\n1 0.83 0 rg\n10 20 100 12 re\nf\n");
});

test("underlineStream: a 1.5 pt bar along the bottom of each line box", () => {
  expect(underlineStream([[10, 20, 110, 32]], [0, 0, 1])).toBe("/GS0 gs\n0 0 1 rg\n10 20 100 1.5 re\nf\n");
});

test("inkStream: a closed filled path, quadratic midpoint curves as cubics", () => {
  const s = inkStream([[0, 0], [10, 0], [0, 10]], [0, 0, 0]);
  const lines = s.trim().split("\n");
  expect(lines.slice(0, 2)).toEqual(["/GS0 gs", "0 0 0 rg"]);
  expect(lines[2]).toMatch(/ m$/);
  expect(lines.filter((l) => l.endsWith(" c"))).toHaveLength(3);
  expect(lines.slice(-2)).toEqual(["h", "f"]);
  // First curve: from (0,0) with control (0,0) to midpoint (5,0).
  expect(lines[3]).toBe("0 0 1.67 0 5 0 c");
});

test("pdfDate: UTC PDF date string", () => {
  expect(pdfDate(Date.UTC(2026, 11, 10, 9, 5, 7))).toBe("D:20261210090507Z");
});

test("strokeOutline: the same outline the SVG path is drawn from (output unchanged by the refactor)", () => {
  expect(strokeOutlinePath(pen)).toBe("M 10.34 9.32 Q 10.34 9.32 15.31 11.65 20.28 13.98 25.22 12.34 30.16 10.7 35.39 14.96 40.62 19.22 40.73 19.34 40.84 19.46 40.91 19.61 40.97 19.76 40.98 19.92 41 20.08 40.96 20.24 40.92 20.39 40.83 20.53 40.75 20.67 40.62 20.77 40.49 20.87 40.34 20.93 40.19 20.98 40.03 20.99 39.87 20.99 39.71 20.94 39.56 20.9 39.43 20.8 39.29 20.71 39.2 20.58 39.11 20.45 39.06 20.29 39.01 20.14 39.01 19.98 39.02 19.81 39.07 19.66 39.13 19.51 39.23 19.38 39.33 19.26 39.47 19.17 39.6 19.08 39.76 19.04 39.92 19 40.08 19.02 40.24 19.03 40.39 19.09 40.54 19.16 40.66 19.26 40.78 19.37 40.86 19.51 40.94 19.65 40.97 19.81 41 19.97 40.98 20.13 40.96 20.29 40.88 20.44 40.81 20.58 40.7 20.7 40.59 20.81 40.44 20.88 40.3 20.96 40.14 20.98 39.97 21 39.82 20.97 39.66 20.94 39.52 20.86 39.38 20.78 39.38 20.78 39.38 20.78 34.61 17.04 29.84 13.3 24.78 14.66 19.72 16.02 14.69 13.35 9.66 10.68 9.58 10.63 9.51 10.58 9.45 10.51 9.38 10.44 9.34 10.36 9.29 10.28 9.27 10.19 9.25 10.11 9.25 10.01 9.24 9.92 9.26 9.83 9.28 9.74 9.33 9.66 9.37 9.58 9.43 9.51 9.48 9.44 9.56 9.39 9.63 9.33 9.72 9.3 9.8 9.27 9.89 9.25 9.99 9.24 10.08 9.25 10.17 9.26 10.25 9.29 10.34 9.32 10.34 9.32 Z");
  expect(strokeOutlinePath(dot)).toBe("M 7.41 4.59 Q 7.41 4.59 7.6 4.85 7.79 5.11 7.89 5.42 7.98 5.73 7.97 6.05 7.96 6.38 7.85 6.68 7.74 6.98 7.54 7.24 7.34 7.49 7.06 7.66 6.79 7.84 6.48 7.92 6.16 7.99 5.84 7.97 5.52 7.94 5.22 7.81 4.92 7.69 4.68 7.47 4.44 7.25 4.28 6.97 4.12 6.69 4.06 6.37 4 6.05 4.04 5.73 4.09 5.41 4.23 5.12 4.38 4.83 4.6 4.6 4.83 4.38 5.12 4.23 5.41 4.09 5.73 4.04 6.05 4 6.37 4.06 6.69 4.12 6.97 4.28 7.25 4.44 7.47 4.68 7.69 4.92 7.81 5.22 7.94 5.52 7.97 5.84 7.99 6.16 7.92 6.48 7.84 6.79 7.66 7.06 7.49 7.34 7.24 7.54 6.98 7.74 6.68 7.85 6.38 7.96 6.05 7.97 5.73 7.98 5.42 7.89 5.11 7.79 4.85 7.6 4.59 7.41 4.59 7.41 4.59 7.41 4.3 7.33 4.02 7.24 3.77 7.1 3.51 6.95 3.3 6.74 3.09 6.53 2.93 6.28 2.78 6.03 2.69 5.75 2.6 5.47 2.57 5.17 2.55 4.88 2.6 4.59 2.65 4.3 2.77 4.03 2.89 3.76 3.07 3.52 3.25 3.29 3.48 3.1 3.71 2.92 3.98 2.79 4.25 2.67 4.53 2.61 4.82 2.56 5.12 2.57 5.41 2.59 6.41 3.59 Z");
  // A single point is a small round outline around it.
  for (const [x = 0, y = 0] of strokeOutline(dot)) expect(Math.hypot(x - 5, y - 5)).toBeLessThanOrEqual(dot.width);
  expect(strokeOutline(pen).length).toBeGreaterThan(3);
});

test("tint: the color that, multiplied at full opacity, looks like the color multiplied at opacity alpha", () => {
  // Over white that is 1 - a(1 - c); over any backdrop B, B·(1 - a(1 - c)) equals (1 - a)B + a·B·c.
  expect(tint([1, 0.831, 0], 0.45)).toEqual([1, 0.924, 0.55]);
  expect(tint([1, 0.831, 0], 0.4)).toEqual([1, 0.932, 0.6]);
  expect(tint([0.2, 0.4, 0.6], 1)).toEqual([0.2, 0.4, 0.6]);
});

test("squareStream: a stroked rectangle inset by half the line width, so the border stays inside the area", () => {
  expect(squareStream([100, 500, 300, 700], [0.18, 0.659, 0.898], 2)).toBe("2 w\n0.18 0.66 0.9 RG\n101 501 198 198 re\nS\n");
});

test("wrapText: words fill each line up to the width; line breaks are kept; a word too long gets a line of its own", () => {
  const width = (s: string) => s.length * 10;
  expect(wrapText("one two three four", 90, width)).toEqual(["one two", "three", "four"]);
  expect(wrapText("a b\n\nc", 90, width)).toEqual(["a b", "", "c"]);
  expect(wrapText("x supercalifragilistic y", 90, width)).toEqual(["x", "supercalifragilistic", "y"]);
});

test("freeTextStream: Helvetica in the text's color, first baseline under the box's top, one line per T*", () => {
  expect(freeTextStream([100, 648, 300, 700], ["<48>", "<49>"], 20, [1, 0.4, 0.4])).toBe(
    "BT\n/Helv 20 Tf\n1 0.4 0.4 rg\n26 TL\n100 681.89 Td\n<48> Tj\nT*\n<49> Tj\nET\n",
  );
});
