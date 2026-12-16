import { expect, test } from "vitest";
import { areaFromPoints, areaRender, imagePath } from "../src/annotations/areaImage";

test("an area is the box between where a drag started and ended, either way round", () => {
  expect(areaFromPoints([300, 500], [100, 700])).toEqual([100, 500, 300, 700]);
  expect(areaFromPoints([100, 700], [300, 500])).toEqual([100, 500, 300, 700]);
});

test("a click or a thin drag makes no area (under 4 points a side)", () => {
  expect(areaFromPoints([100, 100], [102, 300])).toBeNull();
  expect(areaFromPoints([100, 100], [300, 103.9])).toBeNull();
  expect(areaFromPoints([100, 100], [100, 100])).toBeNull();
});

test("an area's image lives in the paper's hidden data folder", () => {
  expect(imagePath("Papers/_data", "1706.03762", "k3j2")).toBe("Papers/_data/1706.03762/images/k3j2.png");
});

test("an area renders at 200 dpi with the area's top-left at the canvas origin", () => {
  const scale = 200 / 72;
  const r = areaRender([100, 500, 300, 700], [0, 0, 612, 792]);
  expect(r.scale).toBeCloseTo(scale, 10);
  expect(r.width).toBe(Math.ceil(200 * scale));
  expect(r.height).toBe(Math.ceil(200 * scale));
  expect(r.offsetX).toBeCloseTo(-100 * scale, 10);
  expect(r.offsetY).toBeCloseTo(-(792 - 700) * scale, 10);
});

test("a page whose box doesn't start at 0,0 still puts the area at the origin", () => {
  const r = areaRender([110, 520, 310, 720], [10, 20, 622, 812]);
  expect(r.offsetX).toBeCloseTo(-100 * r.scale, 10);
  expect(r.offsetY).toBeCloseTo(-(812 - 720) * r.scale, 10);
});

test("a whole letter page stays at 200 dpi (1700 × 2200 px)", () => {
  const r = areaRender([0, 0, 612, 792], [0, 0, 612, 792]);
  expect(r.scale).toBeCloseTo(200 / 72, 10);
  expect([r.width, r.height]).toEqual([1700, 2200]);
});

test("a big area (a poster) is scaled down so its longer side is at most 3000 pixels", () => {
  const r = areaRender([100, 100, 1600, 2100], [0, 0, 1700, 2200]);
  expect(r.scale).toBeLessThan(200 / 72);
  expect(Math.max(r.width, r.height)).toBeLessThanOrEqual(3000);
  expect(Math.max(r.width, r.height)).toBeGreaterThan(2990);
});
