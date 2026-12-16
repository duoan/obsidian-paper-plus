import { expect, test } from "vitest";
import { fractionIn, fractionsFromPdfRect, hitTest, mergeLineRects, pdfPointFromFraction, pdfRectFromFractions, type Viewport } from "../src/annotations/geometry";
import type { Annotation } from "../src/annotations/model";

/** pdf.js PageViewport's transform, copied from pdfjs-dist 6.5 (dontFlip = false, no offsets). */
function viewport(viewBox: number[], scale: number, rotation: 0 | 90 | 180 | 270): Viewport {
  const [vx0 = 0, vy0 = 0, vx1 = 0, vy1 = 0] = viewBox;
  const cx = (vx1 + vx0) / 2;
  const cy = (vy1 + vy0) / 2;
  const [a = 1, b = 0, c = 0, d = -1] = { 0: [1, 0, 0, -1], 90: [0, 1, 1, 0], 180: [-1, 0, 0, 1], 270: [0, -1, -1, 0] }[rotation];
  let ox: number, oy: number, width: number, height: number;
  if (a === 0) {
    ox = Math.abs(cy - vy0) * scale;
    oy = Math.abs(cx - vx0) * scale;
    width = (vy1 - vy0) * scale;
    height = (vx1 - vx0) * scale;
  } else {
    ox = Math.abs(cx - vx0) * scale;
    oy = Math.abs(cy - vy0) * scale;
    width = (vx1 - vx0) * scale;
    height = (vy1 - vy0) * scale;
  }
  return { width, height, transform: [a * scale, b * scale, c * scale, d * scale, ox - a * scale * cx - c * scale * cy, oy - b * scale * cx - d * scale * cy] };
}

const close = (x: number, y: number) => expect(Math.abs(x - y)).toBeLessThan(1e-9);

test("a PDF point maps to the expected fraction on an unrotated letter page", () => {
  const vp = viewport([0, 0, 612, 792], 1, 0);
  const f = fractionsFromPdfRect([72, 700, 172, 712], vp);
  close(f.left, 72 / 612);
  close(f.top, (792 - 712) / 792);
  close(f.width, 100 / 612);
  close(f.height, 12 / 792);
  const [x, y] = pdfPointFromFraction(72 / 612, (792 - 700) / 792, vp);
  close(x, 72);
  close(y, 700);
});

test("fractions → PDF → fractions round-trips for every rotation, scale and a viewBox offset", () => {
  const box = { x0: 0.1, y0: 0.2, x1: 0.45, y1: 0.23 };
  for (const viewBox of [[0, 0, 612, 792], [30, 40, 642, 832]]) {
    for (const scale of [1, 2.5]) {
      for (const rotation of [0, 90, 180, 270] as const) {
        const vp = viewport(viewBox, scale, rotation);
        const pdf = pdfRectFromFractions(box, vp);
        expect(pdf[0]).toBeLessThan(pdf[2]);
        expect(pdf[1]).toBeLessThan(pdf[3]);
        const back = fractionsFromPdfRect(pdf, vp);
        close(back.left, box.x0);
        close(back.top, box.y0);
        close(back.width, box.x1 - box.x0);
        close(back.height, box.y1 - box.y0);
      }
    }
  }
});

test("the PDF rect does not depend on zoom", () => {
  const box = { x0: 0.1, y0: 0.2, x1: 0.45, y1: 0.23 };
  const a = pdfRectFromFractions(box, viewport([0, 0, 612, 792], 1, 0));
  const b = pdfRectFromFractions(box, viewport([0, 0, 612, 792], 3, 0));
  a.forEach((v, i) => close(v, b[i] ?? NaN));
});

test("mergeLineRects joins spans into one box per line and drops junk", () => {
  const r = (left: number, top: number, width: number, height: number) => ({ left, top, width, height });
  const lines = mergeLineRects([
    r(10, 100, 40, 12),
    r(52, 101, 30, 11),
    r(84, 100, 50, 12),
    r(10, 116, 60, 12),
    r(72, 116, 20, 12),
    r(0, 0, 0.5, 12), // too thin
    r(0, 0, 600, 300), // a giant end-of-content box
  ]);
  expect(lines).toEqual([r(10, 100, 124, 12), r(10, 116, 82, 12)]);
});

const ann = (id: string, kind: Annotation["kind"], rects: Annotation["rects"], created: number): Annotation => ({
  id,
  ts: created,
  created,
  author: "mac-0000",
  kind,
  page: 1,
  rects,
  color: "#ffd400",
});

test("hitTest finds the newest annotation under a point", () => {
  const old = ann("old", "highlight", [[70, 690, 300, 702]], 1);
  const newer = ann("new", "underline", [[100, 690, 200, 702]], 2);
  const note = ann("note", "note", [[400, 500, 416, 516]], 3);
  expect(hitTest([150, 695], [old, newer, note])?.id).toBe("new");
  expect(hitTest([80, 695], [old, newer, note])?.id).toBe("old");
  expect(hitTest([408, 508], [old, newer, note])?.id).toBe("note");
  expect(hitTest([69, 695], [old])?.id).toBe("old"); // within tolerance
  expect(hitTest([10, 10], [old, newer, note])).toBeNull();
});

test("fractionIn: a point as fractions of a box (the annotation layer, inside the page's border), clamped to it", () => {
  const box = { left: 10, top: 20, width: 200, height: 100 };
  expect(fractionIn(box, 110, 70)).toEqual([0.5, 0.5]);
  expect(fractionIn(box, 0, 500)).toEqual([0, 1]);
});

test("hitTest: a highlight, note or text box inside an area wins over the area, however new the area", () => {
  const hl = ann("hl", "highlight", [[100, 690, 200, 702]], 1);
  const area = ann("area", "image", [[50, 600, 300, 750]], 2);
  expect(hitTest([150, 695], [hl, area])?.id).toBe("hl");
  expect(hitTest([60, 610], [hl, area])?.id).toBe("area");
});

test("hitTest: a text box or note drawn over a newer highlight is what a tap on it opens", () => {
  const box = ann("box", "text", [[100, 690, 300, 706]], 1);
  const hl = ann("hl", "highlight", [[90, 688, 200, 702]], 2);
  expect(hitTest([150, 695], [box, hl])?.id).toBe("box");
  expect(hitTest([95, 689], [box, hl])?.id).toBe("hl");
});
