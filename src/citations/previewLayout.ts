/** Where the link preview goes and what part of the page it shows. CSS pixels, relative to the reader. */

export interface Size {
  width: number;
  height: number;
}

export interface Box extends Size {
  left: number;
  top: number;
}

/** Which side of the link the preview is on; "over" when the reader is too small for any and it covers the link. */
export type Side = "right" | "left" | "below" | "above" | "over";

/** Space kept between the preview and the reader's edges, and between the preview and the link. */
const EDGE = 8;
const GAP = 8;
/** The preview's share of the reader, and the least it shrinks to before filling a small reader. */
const WIDTH_SHARE = 0.6;
const HEIGHT_SHARE = 0.45;
const MIN_WIDTH = 480;
const MIN_HEIGHT = 320;
/** How far from the window's top-left corner the destination is shown. */
const SCROLL_MARGIN = 24;
/** The arrow stays this far from the preview's corners, clear of their rounding. */
const ARROW_CORNER = 12;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/** The preview window: the destination page at reading size, cut to a share of the reader. */
export function previewSize(page: Size, reader: Size): Size {
  return {
    width: Math.min(page.width, Math.max(MIN_WIDTH, Math.round(reader.width * WIDTH_SHARE)), reader.width - 2 * EDGE),
    height: Math.min(page.height, Math.max(MIN_HEIGHT, Math.round(reader.height * HEIGHT_SHARE)), reader.height - 2 * EDGE),
  };
}

/**
 * Beside the link (right, else left), level with it; when neither side has room, below it, else above it. Always
 * inside the reader, so on a small reader it may cover the link.
 */
export function placePreview(link: Box, reader: Size, size: Size): { left: number; top: number; side: Side } {
  const maxLeft = reader.width - EDGE - size.width;
  const maxTop = reader.height - EDGE - size.height;
  const level = clamp(link.top + link.height / 2 - size.height / 2, EDGE, maxTop);
  const right = link.left + link.width + GAP;
  if (right <= maxLeft) return { left: right, top: level, side: "right" };
  const left = link.left - GAP - size.width;
  if (left >= EDGE) return { left, top: level, side: "left" };
  const across = clamp(link.left, EDGE, maxLeft);
  const below = link.top + link.height + GAP;
  if (below <= maxTop) return { left: across, top: below, side: "below" };
  const above = link.top - GAP - size.height;
  if (above >= EDGE) return { left: across, top: above, side: "above" };
  const roomBelow = reader.height - (link.top + link.height);
  return { left: across, top: roomBelow >= link.top ? clamp(below, EDGE, maxTop) : clamp(above, EDGE, maxTop), side: "over" };
}

/**
 * Where the arrow that points from the preview at its link is centred: on the preview's edge facing the link, level
 * with the link's middle. None when the preview covers the link.
 */
export function previewArrow(link: Box, preview: Box, side: Side): { left: number; top: number } | null {
  const level = clamp(link.top + link.height / 2, preview.top + ARROW_CORNER, preview.top + preview.height - ARROW_CORNER);
  const across = clamp(link.left + link.width / 2, preview.left + ARROW_CORNER, preview.left + preview.width - ARROW_CORNER);
  switch (side) {
    case "right":
      return { left: preview.left, top: level };
    case "left":
      return { left: preview.left + preview.width, top: level };
    case "below":
      return { left: across, top: preview.top };
    case "above":
      return { left: across, top: preview.top + preview.height };
    case "over":
      return null;
  }
}

/** Scroll offsets that put the destination near the window's top-left, without scrolling past the page. */
export function previewScroll(dest: { x: number | null; y: number | null }, page: Size, window: Size): { left: number; top: number } {
  return {
    left: dest.x === null ? 0 : clamp(dest.x - SCROLL_MARGIN, 0, page.width - window.width),
    top: dest.y === null ? 0 : clamp(dest.y - SCROLL_MARGIN, 0, page.height - window.height),
  };
}
