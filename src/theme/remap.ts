import type { PagePalette } from "./color";

/** A rectangle in canvas pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * pdf.js records each drawn image as 6 numbers: three corners (p0, p1, p2) of a parallelogram,
 * normalised to the canvas size. Return the padded pixel bounding box of each, clamped to the canvas.
 */
export function imageRectsFromCoords(coords: ArrayLike<number>, canvasW: number, canvasH: number): Rect[] {
  const rects: Rect[] = [];
  for (let i = 0; i + 5 < coords.length; i += 6) {
    const x0 = coords[i]!, y0 = coords[i + 1]!, x1 = coords[i + 2]!, y1 = coords[i + 3]!, x2 = coords[i + 4]!, y2 = coords[i + 5]!;
    const xs = [x0, x1, x2, x1 + x2 - x0];
    const ys = [y0, y1, y2, y1 + y2 - y0];
    // EPS absorbs float noise from p1 + p2 - p0 so an exact edge doesn't grow by a pixel.
    const left = Math.max(0, Math.floor(Math.min(...xs) * canvasW - 1 + EPS));
    const top = Math.max(0, Math.floor(Math.min(...ys) * canvasH - 1 + EPS));
    const right = Math.min(canvasW, Math.ceil(Math.max(...xs) * canvasW + 1 - EPS));
    const bottom = Math.min(canvasH, Math.ceil(Math.max(...ys) * canvasH + 1 - EPS));
    if (right > left && bottom > top) rects.push({ x: left, y: top, w: right - left, h: bottom - top });
  }
  return rects;
}

const EPS = 1e-6;

/** Pixels whose chroma is below this (0–1) count as gray: text, rules, paper. */
const GRAY_CHROMA = 0.15;

/**
 * Recolour a rendered page in place. Pixels inside `skip` (raster images) and every alpha value are left alone.
 * - `invert` (dark pages): gray pixels are mapped by luminance from white→bg to black→fg; coloured pixels keep hue
 *   and saturation with HSL lightness inverted and clamped to [0.3, 0.8].
 * - `tint` (coloured paper): each channel runs from fg at 0 to bg at 255, so white is the paper, black the ink, and
 *   colours stay recognisable; being linear, it keeps anti-aliased edges smooth.
 */
export function remapPixels(data: Uint8ClampedArray, width: number, height: number, palette: PagePalette, skip: Rect[]): void {
  const [bgR, bgG, bgB] = palette.bg;
  const [fgR, fgG, fgB] = palette.fg;
  const tint = palette.mode === "tint";
  for (let y = 0; y < height; y++) {
    const spans = skip.filter((r) => y >= r.y && y < r.y + r.h);
    let x = 0;
    while (x < width) {
      const span = spans.find((r) => x >= r.x && x < r.x + r.w);
      if (span) {
        x = span.x + span.w;
        continue;
      }
      const i = (y * width + x) * 4;
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      if (tint) {
        data[i] = fgR + ((bgR - fgR) * r) / 255;
        data[i + 1] = fgG + ((bgG - fgG) * g) / 255;
        data[i + 2] = fgB + ((bgB - fgB) * b) / 255;
        x++;
        continue;
      }
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if ((max - min) / 255 < GRAY_CHROMA) {
        const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        data[i] = bgR * l + fgR * (1 - l);
        data[i + 1] = bgG * l + fgG * (1 - l);
        data[i + 2] = bgB * l + fgB * (1 - l);
      } else {
        invertLightness(data, i, r / 255, g / 255, b / 255, max / 255, min / 255);
      }
      x++;
    }
  }
}

function invertLightness(data: Uint8ClampedArray, i: number, r: number, g: number, b: number, max: number, min: number): void {
  const l = (max + min) / 2;
  const d = max - min;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;

  const l2 = Math.min(0.8, Math.max(0.3, 1 - l));
  const c = (1 - Math.abs(2 * l2 - 1)) * s;
  const xx = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l2 - c / 2;
  let rr = 0, gg = 0, bb = 0;
  if (h < 60) [rr, gg, bb] = [c, xx, 0];
  else if (h < 120) [rr, gg, bb] = [xx, c, 0];
  else if (h < 180) [rr, gg, bb] = [0, c, xx];
  else if (h < 240) [rr, gg, bb] = [0, xx, c];
  else if (h < 300) [rr, gg, bb] = [xx, 0, c];
  else [rr, gg, bb] = [c, 0, xx];
  data[i] = (rr + m) * 255;
  data[i + 1] = (gg + m) * 255;
  data[i + 2] = (bb + m) * 255;
}
