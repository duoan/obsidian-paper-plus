import type { PdfRect } from "../annotations/model";

/** Geometry and appearance-stream content for the PDF annotations an export writes. All in PDF user space. */

export type Rgb = [number, number, number];

/** Underline bar thickness in points (about the 2 px the reader draws at 100 %). */
export const UNDERLINE_PT = 1.5;

const n2 = (v: number): string => String(Math.round(v * 100) / 100);
const n3 = (v: number): number => Math.round(v * 1000) / 1000;

/** CSS hex color (#rgb or #rrggbb) as PDF RGB components 0–1. Anything else is black. */
export function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return [0, 0, 0];
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => n3(parseInt(h.slice(i, i + 2), 16) / 255)) as Rgb;
}

/**
 * The color that, multiplied at full opacity, looks the same as `rgb` multiplied at opacity `alpha` over any
 * backdrop B: B·(1 − a(1 − c)) = (1 − a)·B + a·B·c. Lets a highlight carry its opacity without /CA, which some
 * readers (Preview) ignore.
 */
export function tint(rgb: Rgb, alpha: number): Rgb {
  return rgb.map((c) => n3(1 - alpha * (1 - c))) as Rgb;
}

/** /QuadPoints for line boxes: upper-left, upper-right, lower-left, lower-right of each (the order readers expect). */
export function quadPoints(rects: PdfRect[]): number[] {
  return rects.flatMap(([x1, y1, x2, y2]) => [x1, y2, x2, y2, x1, y1, x2, y1]);
}

/** The union of rects, grown by `pad` on every side. */
export function boundsOf(rects: PdfRect[], pad = 0): PdfRect {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rects) {
    x1 = Math.min(x1, r[0]);
    y1 = Math.min(y1, r[1]);
    x2 = Math.max(x2, r[2]);
    y2 = Math.max(y2, r[3]);
  }
  return [x1 - pad, y1 - pad, x2 + pad, y2 + pad];
}

const fill = (rgb: Rgb): string => `/GS0 gs\n${rgb.map(n2).join(" ")} rg\n`;
const box = (x: number, y: number, w: number, h: number): string => `${[x, y, w, h].map(n2).join(" ")} re\n`;

/** A filled box per line; opacity and blend come from the GS0 graphics state. */
export function highlightStream(rects: PdfRect[], rgb: Rgb): string {
  return `${fill(rgb)}${rects.map(([x1, y1, x2, y2]) => box(x1, y1, x2 - x1, y2 - y1)).join("")}f\n`;
}

/** A bar along the bottom of each line box. */
export function underlineStream(rects: PdfRect[], rgb: Rgb): string {
  return `${fill(rgb)}${rects.map(([x1, y1, x2]) => box(x1, y1, x2 - x1, UNDERLINE_PT)).join("")}f\n`;
}

/**
 * A closed, filled outline drawn like the reader's SVG path: from each point, a quadratic curve with that point as
 * control to the midpoint of the next edge. PDF has only cubics, so each quadratic is raised to a cubic.
 */
export function inkStream(outline: number[][], rgb: Rgb): string {
  const pts = outline.map(([x = 0, y = 0]) => [x, y] as const);
  const first = pts[0];
  if (!first) return "";
  const out = [fill(rgb).trimEnd(), `${n2(first[0])} ${n2(first[1])} m`];
  let [cx, cy] = first;
  pts.forEach(([qx, qy], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length] ?? first;
    const [ex, ey] = [(qx + nx) / 2, (qy + ny) / 2];
    const c1 = [cx + (2 / 3) * (qx - cx), cy + (2 / 3) * (qy - cy)];
    const c2 = [ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey)];
    out.push(`${[...c1, ...c2, ex, ey].map(n2).join(" ")} c`);
    [cx, cy] = [ex, ey];
  });
  out.push("h", "f");
  return `${out.join("\n")}\n`;
}

/** A PDF date string in UTC, e.g. D:20261210090507Z. */
export function pdfDate(ms: number): string {
  const d = new Date(ms);
  const p = (v: number): string => String(v).padStart(2, "0");
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/** An area's frame: a rectangle stroked inside the area (inset by half the line width). */
export function squareStream(rect: PdfRect, rgb: Rgb, width: number): string {
  const [x1, y1, x2, y2] = rect;
  const h = width / 2;
  return `${n2(width)} w\n${rgb.map(n2).join(" ")} RG\n${box(x1 + h, y1 + h, x2 - x1 - width, y2 - y1 - width)}S\n`;
}

/** Text broken into lines no wider than `maxWidth` (by `width`), word by word; its own line breaks are kept. */
export function wrapText(text: string, maxWidth: number, width: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/ +/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && width(next) > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** Line height of a text box, as a multiple of its font size (the reader's CSS line-height). */
export const TEXT_LINE = 1.3;
/** Where a line's baseline sits under its top, in font sizes: half the leading, then Helvetica's ascent (0.718). */
const FIRST_BASELINE = (TEXT_LINE - (0.718 + 0.207)) / 2 + 0.718;

/** A text box's text: Helvetica (/Helv) lines in its color from the box's top-left, `hexLines` already encoded. */
export function freeTextStream(rect: PdfRect, hexLines: string[], fontSize: number, rgb: Rgb): string {
  const out = ["BT", `/Helv ${n2(fontSize)} Tf`, `${rgb.map(n2).join(" ")} rg`, `${n2(fontSize * TEXT_LINE)} TL`, `${n2(rect[0])} ${n2(rect[3] - FIRST_BASELINE * fontSize)} Td`];
  hexLines.forEach((line, i) => {
    if (i > 0) out.push("T*");
    out.push(`${line} Tj`);
  });
  out.push("ET");
  return `${out.join("\n")}\n`;
}
