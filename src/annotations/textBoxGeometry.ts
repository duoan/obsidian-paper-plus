import type { FractionRect } from "./geometry";
import type { PdfRect } from "./model";

/** A new text box's width in PDF points. */
export const TEXT_BOX_WIDTH = 200;
/** One line's height, as a multiple of the font size. */
const LINE = 1.4;

const round = (v: number): number => Math.round(v * 100) / 100;

/**
 * A new text box with its top-left corner at a tap (PDF space, y up): 200 points wide, one line tall. Given the page's
 * bounds, it shifts left rather than run off the right edge.
 */
export function textBoxRect(x: number, y: number, fontSize: number, page?: PdfRect): PdfRect {
  const left = page ? Math.max(page[0], Math.min(x, page[2] - TEXT_BOX_WIDTH)) : x;
  return [round(left), round(y - fontSize * LINE), round(left + TEXT_BOX_WIDTH), round(y)];
}

/**
 * Whether a page with this rotation (degrees, the page's own plus the view's) is shown upright. Text boxes are laid out
 * along the PDF's x axis, which on a turned page doesn't run across the screen.
 */
export function uprightPage(rotation: number): boolean {
  return ((rotation % 360) + 360) % 360 === 0;
}

/** Where a box moved by its grip to (left, top) ends up: kept whole on its page (all in fractions of the page). */
export function keepOnPage(pos: FractionRect, left: number, top: number): FractionRect {
  const clamp = (v: number, max: number): number => Math.max(0, Math.min(max, v));
  const round = (v: number): number => Math.round(v * 1e6) / 1e6;
  return { ...pos, left: round(clamp(left, 1 - pos.width)), top: round(clamp(top, 1 - pos.height)) };
}

/** Nothing but spaces and line breaks: such a box is removed, not kept invisible. */
export function textBoxIsEmpty(text: string | undefined): boolean {
  return !text?.trim();
}
