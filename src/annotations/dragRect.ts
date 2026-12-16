import { pdfPointFromFraction, type Viewport } from "./geometry";
import type { PdfRect } from "./model";

/** Which edges of a PDF rect a drag moves: all four to move it, two (a corner) to resize it. */
export interface Edges {
  x1: boolean;
  y1: boolean;
  x2: boolean;
  y2: boolean;
}

export const MOVE: Edges = { x1: true, y1: true, x2: true, y2: true };

const round = (v: number): number => Math.round(v * 100) / 100 + 0; // + 0: no -0
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** One axis of a resize: the moved edge follows the drag inside [lo, hi], at least `min` from the fixed one. */
function resizeAxis(a: number, b: number, moveA: boolean, moveB: boolean, d: number, lo: number, hi: number, min: number): [number, number] {
  if (moveA === moveB) return [a, b];
  const fixed = moveA ? b : a;
  let moving = clamp((moveA ? a : b) + d, lo, hi);
  if (Math.abs(moving - fixed) < min) {
    moving = moving >= fixed ? fixed + min : fixed - min;
    if (moving > hi) moving = fixed - min;
    if (moving < lo) moving = fixed + min;
  }
  return [Math.min(fixed, moving), Math.max(fixed, moving)];
}

/** A rect after a drag of (dx, dy) PDF points on the given edges, kept on the page and at least `min` a side. */
export function dragRect(rect: PdfRect, edges: Edges, dx: number, dy: number, bounds: PdfRect, min: number): PdfRect {
  const [x1, y1, x2, y2] = rect;
  const [bx1, by1, bx2, by2] = bounds;
  if (edges.x1 && edges.x2 && edges.y1 && edges.y2) {
    const nx = clamp(x1 + dx, bx1, bx2 - (x2 - x1));
    const ny = clamp(y1 + dy, by1, by2 - (y2 - y1));
    return [nx, ny, nx + (x2 - x1), ny + (y2 - y1)].map(round) as PdfRect;
  }
  const [nx1, nx2] = resizeAxis(x1, x2, edges.x1, edges.x2, dx, bx1, bx2, min);
  const [ny1, ny2] = resizeAxis(y1, y2, edges.y1, edges.y2, dy, by1, by2, min);
  return [nx1, ny1, nx2, ny2].map(round) as PdfRect;
}

/** The edges of the rect's corner nearest a point (a handle's place in PDF space, so rotation doesn't matter). */
export function cornerEdges(rect: PdfRect, p: [number, number]): Edges {
  const [x1, y1, x2, y2] = rect;
  const left = Math.abs(p[0] - x1) <= Math.abs(p[0] - x2);
  const bottom = Math.abs(p[1] - y1) <= Math.abs(p[1] - y2);
  return { x1: left, y1: bottom, x2: !left, y2: !bottom };
}

/** The page box in PDF space. */
export function pageBounds(vp: Viewport): PdfRect {
  const [ax, ay] = pdfPointFromFraction(0, 0, vp);
  const [bx, by] = pdfPointFromFraction(1, 1, vp);
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)].map(round) as PdfRect;
}
