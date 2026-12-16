import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test } from "vitest";
import { areaFromPoints, areaRender, imagePath } from "../src/annotations/areaImage";

/** pdf.js's viewport for an unrotated page at scale 1: x from the box's left, y down from its top. */
const flat = ([left = 0, , , top = 0]: number[]) => ({
  convertToViewportPoint: (x: number, y: number) => [x - left, top - y],
});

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
  const r = areaRender([100, 500, 300, 700], flat([0, 0, 612, 792]));
  expect(r.scale).toBeCloseTo(scale, 10);
  expect(r.width).toBe(Math.ceil(200 * scale));
  expect(r.height).toBe(Math.ceil(200 * scale));
  expect(r.offsetX).toBeCloseTo(-100 * scale, 10);
  expect(r.offsetY).toBeCloseTo(-(792 - 700) * scale, 10);
});

test("a page whose box doesn't start at 0,0 still puts the area at the origin", () => {
  const r = areaRender([110, 520, 310, 720], flat([10, 20, 622, 812]));
  expect(r.offsetX).toBeCloseTo(-100 * r.scale, 10);
  expect(r.offsetY).toBeCloseTo(-(812 - 720) * r.scale, 10);
});

test("a whole letter page stays at 200 dpi (1700 × 2200 px)", () => {
  const r = areaRender([0, 0, 612, 792], flat([0, 0, 612, 792]));
  expect(r.scale).toBeCloseTo(200 / 72, 10);
  expect([r.width, r.height]).toEqual([1700, 2200]);
});

test("a big area (a poster) is scaled down so its longer side is at most 3000 pixels", () => {
  const r = areaRender([100, 100, 1600, 2100], flat([0, 0, 1700, 2200]));
  expect(r.scale).toBeLessThan(200 / 72);
  expect(Math.max(r.width, r.height)).toBeLessThanOrEqual(3000);
  expect(Math.max(r.width, r.height)).toBeGreaterThan(2990);
});

test("an area on a rotated page (/Rotate 90, as for landscape tables) is cut as it's shown: sides swapped, at the origin", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([612, 792]).setRotation(degrees(90));
  const task = getDocument({ data: await pdf.save() });
  try {
    const page = await (await task.promise).getPage(1);
    const rect = [100, 500, 300, 600] as [number, number, number, number]; // 200 pt wide, 100 pt tall in PDF space
    const r = areaRender(rect, page.getViewport({ scale: 1, rotation: page.rotate }));
    expect([r.width, r.height]).toEqual([Math.ceil(100 * r.scale), Math.ceil(200 * r.scale)]);
    const vp = page.getViewport({ scale: r.scale, rotation: page.rotate, offsetX: r.offsetX, offsetY: r.offsetY });
    const [ax = 0, ay = 0] = vp.convertToViewportPoint(rect[0], rect[1]) as number[];
    const [bx = 0, by = 0] = vp.convertToViewportPoint(rect[2], rect[3]) as number[];
    expect(Math.min(ax, bx)).toBeCloseTo(0, 6);
    expect(Math.min(ay, by)).toBeCloseTo(0, 6);
  } finally {
    await task.destroy();
  }
});
