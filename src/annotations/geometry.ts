import type { Annotation, PdfRect } from "./model";

/** The parts of a pdf.js PageViewport we need: page box size in CSS px and the PDF → viewport matrix. */
export interface Viewport {
  width: number;
  height: number;
  transform: number[];
  /** Degrees the page is turned as shown (pdf.js's PageViewport has it; plain test viewports leave it out = upright). */
  rotation?: number;
}

export interface FractionRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface BoxLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

function matrix(vp: Viewport): [number, number, number, number, number, number] {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = vp.transform;
  return [a, b, c, d, e, f];
}

function apply(vp: Viewport, x: number, y: number): [number, number] {
  const [a, b, c, d, e, f] = matrix(vp);
  return [a * x + c * y + e, b * x + d * y + f];
}

function applyInverse(vp: Viewport, x: number, y: number): [number, number] {
  const [a, b, c, d, e, f] = matrix(vp);
  const det = a * d - b * c;
  const xt = x - e;
  const yt = y - f;
  return [(xt * d - yt * c) / det, (yt * a - xt * b) / det];
}

/** A screen point as fractions of a box (0..1 each way, clamped to it). */
export function fractionIn(box: BoxLike, x: number, y: number): [number, number] {
  const clamp = (v: number): number => Math.max(0, Math.min(1, v));
  return [clamp((x - box.left) / box.width), clamp((y - box.top) / box.height)];
}

/** A point given as fractions of the page box (0..1, top-left origin) in PDF user space. */
export function pdfPointFromFraction(fx: number, fy: number, vp: Viewport): [number, number] {
  return applyInverse(vp, fx * vp.width, fy * vp.height);
}

/** A box given as fractions of the page box → a normalized PDF rect. */
export function pdfRectFromFractions(r: { x0: number; y0: number; x1: number; y1: number }, vp: Viewport): PdfRect {
  const [ax, ay] = pdfPointFromFraction(r.x0, r.y0, vp);
  const [bx, by] = pdfPointFromFraction(r.x1, r.y1, vp);
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
}

/** A PDF rect → fractions of the page box, for zoom-independent positioning. */
export function fractionsFromPdfRect(r: PdfRect, vp: Viewport): FractionRect {
  const [ax, ay] = apply(vp, r[0], r[1]);
  const [bx, by] = apply(vp, r[2], r[3]);
  return {
    left: Math.min(ax, bx) / vp.width,
    top: Math.min(ay, by) / vp.height,
    width: Math.abs(ax - bx) / vp.width,
    height: Math.abs(ay - by) / vp.height,
  };
}

/** One box per text line from a selection's client rects (one per span), without slivers and giant boxes. */
export function mergeLineRects(rects: BoxLike[]): BoxLike[] {
  const usable = rects.filter((r) => r.width >= 1 && r.height >= 1);
  if (!usable.length) return [];
  const heights = usable.map((r) => r.height).sort((a, b) => a - b);
  const median = heights[Math.floor(heights.length / 2)] ?? 0;
  const lines: BoxLike[] = [];
  // Left to right, so each span meets the line it continues before any span further along it.
  for (const r of usable.filter((x) => x.height <= 3 * median).sort((a, b) => a.left - b.left || a.top - b.top)) {
    const line = lines.find((l) => {
      const overlap = Math.min(l.top + l.height, r.top + r.height) - Math.max(l.top, r.top);
      const gap = Math.max(l.left, r.left) - Math.min(l.left + l.width, r.left + r.width);
      return overlap >= 0.5 * Math.min(l.height, r.height) && gap < Math.max(l.height, r.height);
    });
    if (!line) {
      lines.push({ ...r });
      continue;
    }
    const right = Math.max(line.left + line.width, r.left + r.width);
    const bottom = Math.max(line.top + line.height, r.top + r.height);
    line.left = Math.min(line.left, r.left);
    line.top = Math.min(line.top, r.top);
    line.width = right - line.left;
    line.height = bottom - line.top;
  }
  return lines.sort((a, b) => a.top - b.top || a.left - b.left);
}

/** The annotation under a PDF-space point (with a little tolerance): the one drawn on top (notes and text boxes, then highlights and underlines, then areas), then the newest. */
export function hitTest(point: [number, number], annotations: Annotation[], tolerance = 2): Annotation | null {
  const [x, y] = point;
  let best: Annotation | null = null;
  for (const a of annotations) {
    const hit = a.rects.some((r) => x >= r[0] - tolerance && x <= r[2] + tolerance && y >= r[1] - tolerance && y <= r[3] + tolerance);
    // As they're drawn, top first: notes and text boxes over highlights and underlines, over areas; then the newest.
    const rank = (x: Annotation): number => (x.kind === "image" ? 0 : x.kind === "note" || x.kind === "text" ? 2 : 1);
    if (hit && (!best || rank(a) > rank(best) || (rank(a) === rank(best) && a.created > best.created))) best = a;
  }
  return best;
}
