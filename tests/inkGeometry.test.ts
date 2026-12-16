import { expect, test } from "vitest";
import { clampToBox, laserAlpha, simplifyPoints, strokeHit, strokeHitAlong, strokeOutlinePath, svgTransform } from "../src/ink/geometry";
import type { Stroke } from "../src/ink/model";

type P = [number, number, number];
const stroke = (points: P[], over: Partial<Stroke> = {}): Stroke => ({ id: "s", ts: 1, page: 1, tool: "pen", color: "#000", width: 2, opacity: 1, points, created: 1, author: "x", ...over });

test("simplifyPoints: a long straight constant-pressure line collapses to its ends", () => {
  const line: P[] = Array.from({ length: 2000 }, (_, i) => [i * 0.5, 100, 0.5]);
  expect(simplifyPoints(line)).toEqual([line[0], line[1999]]);
});

test("simplifyPoints keeps a curve within 0.15 pt of the original and keeps pressure changes", () => {
  const circle: P[] = Array.from({ length: 1000 }, (_, i) => {
    const t = (i / 999) * Math.PI;
    return [300 + 100 * Math.cos(t), 300 + 100 * Math.sin(t), 0.5];
  });
  const kept = simplifyPoints(circle);
  expect(kept.length).toBeLessThan(120);
  for (const p of circle) {
    const d = Math.min(...kept.slice(1).map((q, i) => segDist(p, kept[i]!, q)));
    expect(d).toBeLessThan(0.16);
  }
  const ramp: P[] = Array.from({ length: 100 }, (_, i) => [i, 0, i < 50 ? 0.2 : 0.9]);
  expect(simplifyPoints(ramp).some((p) => p[2] === 0.9)).toBe(true);
  expect(simplifyPoints(ramp).some((p) => p[2] === 0.2)).toBe(true);
});

function segDist(p: P, a: P, b: P): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

test("simplifyPoints drops exact duplicates and keeps a single tap", () => {
  expect(simplifyPoints([[1, 1, 0.5], [1, 1, 0.5], [1, 1, 0.5]])).toEqual([[1, 1, 0.5]]);
});

test("clampToBox keeps a point inside the page box", () => {
  expect(clampToBox([-5, 900, 0.5], [0, 0, 612, 792])).toEqual([0, 792, 0.5]);
  expect(clampToBox([100, 100, 0.7], [0, 0, 612, 792])).toEqual([100, 100, 0.7]);
});

test("strokeOutlinePath gives a closed path of finite numbers, for pen, highlighter and a dot", () => {
  for (const s of [stroke([[10, 10, 0.4], [50, 20, 0.8], [90, 60, 0.6]]), stroke([[10, 10, 0.5], [90, 10, 0.5]], { tool: "highlighter", width: 10 }), stroke([[5, 5, 0.5]])]) {
    const d = strokeOutlinePath(s);
    expect(d.startsWith("M")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    const nums = d.split(/[\sMQZ]+/).filter(Boolean).map(Number);
    expect(nums.length).toBeGreaterThan(4);
    expect(nums.every(Number.isFinite)).toBe(true);
  }
});

test("strokeHit: within radius + half the width counts, further away doesn't", () => {
  const s = stroke([[0, 0, 0.5], [100, 0, 0.5]], { width: 4 });
  expect(strokeHit(s, [50, 3.9], 2)).toBe(true); // 3.9 ≤ 2 + 2
  expect(strokeHit(s, [50, 4.1], 2)).toBe(false);
  expect(strokeHit(s, [103, 0], 2)).toBe(true); // past the end, within reach
  expect(strokeHit(stroke([[10, 10, 0.5]]), [11, 11], 1)).toBe(true); // single dot
});

test("svgTransform is the viewport matrix, so a rotated page maps PDF points like pdf.js does", () => {
  // pdf.js PageViewport for a 612×792 page, rotation 90, scale 1: transform [0, 1, 1, 0, 0, 0]
  const vp = { width: 792, height: 612, transform: [0, 1, 1, 0, 0, 0] };
  expect(svgTransform(vp)).toBe("matrix(0 1 1 0 0 0)");
  const m = svgTransform({ width: 612, height: 792, transform: [1, 0, 0, -1, 0, 792] });
  expect(m).toBe("matrix(1 0 0 -1 0 792)");
});

test("laserAlpha fades from 1 to 0 over its life", () => {
  expect(laserAlpha(0)).toBe(1);
  expect(laserAlpha(350)).toBeGreaterThan(0);
  expect(laserAlpha(350)).toBeLessThan(1);
  expect(laserAlpha(700)).toBe(0);
  expect(laserAlpha(2000)).toBe(0);
  expect(laserAlpha(100)).toBeGreaterThan(laserAlpha(200));
});

/** [minX, minY, maxX, maxY] of every coordinate in an SVG path. */
function bbox(d: string): number[] {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

test("the saved (simplified) stroke reaches the same corners and ends as the live (dense) one", () => {
  const pen = (points: Array<[number, number, number]>): Stroke => ({ id: "s", ts: 1, page: 1, tool: "pen", color: "#000000", width: 1, opacity: 1, points, created: 1, author: "x" });
  const along = (from: [number, number], to: [number, number], step = 0.1): Array<[number, number, number]> => {
    const n = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / step);
    return Array.from({ length: n }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n, 0.5]);
  };
  const v = [...along([0, 0], [5, 10]), ...along([5, 10], [10, 0]), [10, 0, 0.5] as [number, number, number]];
  const shaft = [...along([0, 0], [50, 0]), [50, 0, 0.5] as [number, number, number]];
  for (const dense of [v, shaft]) {
    const live = bbox(strokeOutlinePath(pen(dense)));
    const saved = bbox(strokeOutlinePath(pen(simplifyPoints(dense))));
    saved.forEach((value, i) => expect(Math.abs(value - (live[i] ?? 0))).toBeLessThan(0.5));
  }
  expect(bbox(strokeOutlinePath(pen(simplifyPoints(v))))[3]).toBeGreaterThan(9.5); // the V's tip is at y = 10
  expect(bbox(strokeOutlinePath(pen(simplifyPoints(shaft))))[2]).toBeGreaterThan(49.5); // the shaft ends at x = 50
});

test("strokeHitAlong: a fast eraser swipe whose samples land on both sides of a stroke still erases it", () => {
  const s = stroke([[50, 0, 0.5], [50, 100, 0.5]], { width: 2 });
  expect(strokeHit(s, [0, 50], 2) || strokeHit(s, [100, 50], 2)).toBe(false); // neither sample touches it
  expect(strokeHitAlong(s, [0, 50], [100, 50], 2)).toBe(true);
  expect(strokeHitAlong(s, [0, 150], [100, 150], 2)).toBe(false); // passes below its end
  expect(strokeHitAlong(s, [0, 103], [100, 103], 2)).toBe(true); // within reach of its end
  expect(strokeHitAlong(s, [52, 50], [52, 50], 2)).toBe(true); // a single sample, as strokeHit
});
