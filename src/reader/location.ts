import type { ViewLocation } from "./history";

export interface PageBox {
  /** Offset of the page's top edge from the top of the scroll content. */
  top: number;
  height: number;
}

/**
 * Which page is at scroll offset `scrollTop`, and how far into it (0–1).
 * Uses geometry only, so it is right even before pdf.js updates currentPageNumber
 * (which it does in an animation frame).
 */
export function locateInPages(scrollTop: number, pages: PageBox[]): ViewLocation {
  if (pages.length === 0) return { page: 1, yRatio: 0 };
  for (let i = 0; i < pages.length; i++) {
    const box = pages[i]!;
    if (scrollTop < box.top + box.height) {
      const yRatio = box.height > 0 ? (scrollTop - box.top) / box.height : 0;
      return { page: i + 1, yRatio: Math.min(1, Math.max(0, yRatio)) };
    }
  }
  return { page: pages.length, yRatio: 1 };
}
