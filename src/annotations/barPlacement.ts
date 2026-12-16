/** A horizontal span on screen, in px. */
export interface Span {
  left: number;
  width: number;
}

/** Space kept between a bar and the view's edge, in px. */
const MARGIN = 8;

/**
 * How far to move a bar (a text box's colors, sizes and delete) left so it stays inside the view: 0 if it fits, never so
 * far that its left edge leaves the view.
 */
export function barShift(bar: Span, view: Span): number {
  const overflow = bar.left + bar.width - (view.left + view.width - MARGIN);
  if (overflow <= 0) return 0;
  const room = bar.left - (view.left + MARGIN);
  return -Math.max(0, Math.min(overflow, room));
}
