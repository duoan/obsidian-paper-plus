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
/** The preview's height as a share of the reader, and the least it shrinks to before filling a small reader. */
const HEIGHT_SHARE = 0.5;
const MIN_HEIGHT = 320;
/** Narrower than this, a window beside the link shows too little; it goes below or above the link instead. */
const MIN_SIDE_WIDTH = 320;
/** How far from the window's top-left corner the destination is shown. */
const SCROLL_MARGIN = 24;
/** The arrow stays this far from the preview's corners, clear of their rounding. */
const ARROW_CORNER = 12;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/**
 * Where the preview goes and how big it is, as in Zotero: beside the link, on the side with more room, as wide as that
 * room (up to the page's width) and level with the link. When neither side leaves a useful width, it spans the reader
 * below the link, else above it; on a reader too small for either it covers the link. Always inside the reader.
 */
export function placePreview(link: Box, reader: Size, page: Size): Box & { side: Side } {
  const height = Math.min(page.height, Math.max(MIN_HEIGHT, Math.round(reader.height * HEIGHT_SHARE)), reader.height - 2 * EDGE);
  const maxTop = reader.height - EDGE - height;
  const rightRoom = reader.width - EDGE - (link.left + link.width + GAP);
  const leftRoom = link.left - GAP - EDGE;
  if (Math.max(rightRoom, leftRoom) >= MIN_SIDE_WIDTH) {
    const top = clamp(link.top + link.height / 2 - height / 2, EDGE, maxTop);
    if (rightRoom >= leftRoom) return { left: link.left + link.width + GAP, top, width: Math.min(page.width, rightRoom), height, side: "right" };
    const width = Math.min(page.width, leftRoom);
    return { left: link.left - GAP - width, top, width, height, side: "left" };
  }
  const width = Math.min(page.width, reader.width - 2 * EDGE);
  const left = clamp(link.left, EDGE, reader.width - EDGE - width);
  const below = link.top + link.height + GAP;
  if (below <= maxTop) return { left, top: below, width, height, side: "below" };
  const above = link.top - GAP - height;
  if (above >= EDGE) return { left, top: above, width, height, side: "above" };
  const roomBelow = reader.height - (link.top + link.height);
  return { left, top: roomBelow >= link.top ? clamp(below, EDGE, maxTop) : clamp(above, EDGE, maxTop), width, height, side: "over" };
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
