import { getStroke } from "perfect-freehand";
import type { Viewport } from "../annotations/geometry";
import type { Stroke } from "./model";

type Point = [number, number, number];

/** Distance from p to segment ab, and where along it (0..1) the nearest point lies. */
function nearest(p: readonly number[], a: readonly number[], b: readonly number[]): { d: number; t: number } {
  const [px = 0, py = 0] = p;
  const [ax = 0, ay = 0] = a;
  const [bx = 0, by = 0] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return { d: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t };
}

/**
 * Fewer points, same look: drops repeated points, then Ramer–Douglas–Peucker keeping every point
 * that is more than `eps` pt off the simplified line or whose pressure differs from the
 * interpolated pressure by more than `pressureEps`.
 */
export function simplifyPoints(points: Point[], eps = 0.15, pressureEps = 0.1): Point[] {
  const pts: Point[] = [];
  for (const p of points) {
    const last = pts.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.01 || Math.abs(p[2] - last[2]) >= 0.01) pts.push(p);
  }
  if (pts.length <= 2) return pts;
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const a = pts[s]!;
    const b = pts[e]!;
    let worst = 1;
    let index = -1;
    for (let i = s + 1; i < e; i++) {
      const p = pts[i]!;
      const { d, t } = nearest(p, a, b);
      const pressure = a[2] + t * (b[2] - a[2]);
      const score = Math.max(d / eps, Math.abs(p[2] - pressure) / pressureEps);
      if (score > worst) {
        worst = score;
        index = i;
      }
    }
    if (index >= 0) {
      keep[index] = true;
      stack.push([s, index], [index, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** A point clamped into the page box [x0, y0, x1, y1] (pressure untouched). */
export function clampToBox(p: Point, box: [number, number, number, number]): Point {
  const [x0, y0, x1, y1] = box;
  return [Math.min(x1, Math.max(x0, p[0])), Math.min(y1, Math.max(y0, p[1])), p[2]];
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** SVG path data for a closed outline (quadratic curves through midpoints). */
function pathFromOutline(outline: number[][]): string {
  const first = outline[0];
  if (!first) return "";
  const parts: Array<string | number> = ["M", r2(first[0] ?? 0), r2(first[1] ?? 0), "Q"];
  outline.forEach(([x0 = 0, y0 = 0], i) => {
    const [x1 = 0, y1 = 0] = outline[(i + 1) % outline.length] ?? [];
    parts.push(r2(x0), r2(y0), r2((x0 + x1) / 2), r2((y0 + y1) / 2));
  });
  parts.push("Z");
  return parts.join(" ");
}

/** The stroke's filled outline as polygon points in PDF units (perfect-freehand); a dot is a small octagon. */
export function strokeOutline(stroke: Stroke): number[][] {
  const realPressure = stroke.points.some((p) => p[2] !== 0.5);
  const highlighter = stroke.tool === "highlighter";
  let outline = getStroke(stroke.points, {
    size: stroke.width,
    thinning: highlighter || !realPressure ? 0 : 0.6,
    smoothing: 0.5,
    streamline: 0, // saved strokes are simplified (RDP); streamline would pull their corners inward
    simulatePressure: false,
    last: true,
    ...(highlighter ? { start: { cap: false }, end: { cap: false } } : {}),
  });
  if (outline.length < 3) {
    // A dot (or a degenerate highlighter tap): a small octagon of the stroke's width.
    const [x = 0, y = 0] = stroke.points[0] ?? [];
    const r = stroke.width / 2;
    outline = Array.from({ length: 8 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 4), y + r * Math.sin((i * Math.PI) / 4)]);
  }
  return outline;
}

/** The stroke's filled outline as SVG path data, in PDF units. */
export function strokeOutlinePath(stroke: Stroke): string {
  return pathFromOutline(strokeOutline(stroke));
}

/** Whether a point (PDF units) is within `radius` of the stroke's centre line plus half its width. */
export function strokeHit(stroke: Stroke, point: [number, number], radius: number): boolean {
  const reach = radius + stroke.width / 2;
  const pts = stroke.points;
  if (pts.length === 1) return Math.hypot(point[0] - pts[0]![0], point[1] - pts[0]![1]) <= reach;
  for (let i = 1; i < pts.length; i++) if (nearest(point, pts[i - 1]!, pts[i]!).d <= reach) return true;
  return false;
}

/** Whether segments ab and cd cross (touching counts). */
function crosses(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): boolean {
  const side = (p: readonly number[], q: readonly number[], r: readonly number[]): number =>
    Math.sign(((q[0] ?? 0) - (p[0] ?? 0)) * ((r[1] ?? 0) - (p[1] ?? 0)) - ((q[1] ?? 0) - (p[1] ?? 0)) * ((r[0] ?? 0) - (p[0] ?? 0)));
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

/** Distance between segments ab and cd. */
function segmentGap(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): number {
  if (crosses(a, b, c, d)) return 0;
  return Math.min(nearest(a, c, d).d, nearest(b, c, d).d, nearest(c, a, b).d, nearest(d, a, b).d);
}

/**
 * Whether an eraser moving from `from` to `to` (PDF units) passes within `radius` of the stroke plus half its width.
 * A fast swipe samples points far apart; the whole path between them erases, not just the samples.
 */
export function strokeHitAlong(stroke: Stroke, from: [number, number], to: [number, number], radius: number): boolean {
  const reach = radius + stroke.width / 2;
  const pts = stroke.points;
  if (pts.length === 1) return nearest(pts[0]!, from, to).d <= reach;
  for (let i = 1; i < pts.length; i++) if (segmentGap(from, to, pts[i - 1]!, pts[i]!) <= reach) return true;
  return false;
}

const r6 = (v: number): string => String(Math.round(v * 1e6) / 1e6);

/** SVG `transform` mapping PDF user space to the viewport (same matrix convention as pdf.js). */
export function svgTransform(vp: Viewport): string {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = vp.transform;
  return `matrix(${[a, b, c, d, e, f].map(r6).join(" ")})`;
}

/** Opacity of a laser point `ageMs` old: full, then fading out by `lifeMs`. */
export function laserAlpha(ageMs: number, lifeMs = 700): number {
  const t = Math.min(1, Math.max(0, ageMs / lifeMs));
  return 1 - t * t;
}
