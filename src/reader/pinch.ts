/** Two touch points in client pixels. */
export type TouchPair = [[number, number], [number, number]];

function distance([[x0, y0], [x1, y1]]: TouchPair): number {
  return Math.hypot(x1 - x0, y1 - y0);
}

/**
 * The scale for a pinch, from the scale and finger distance when it began. Measured from the start
 * rather than event to event: pdf.js rounds each new scale to 0.01, which would swallow the small
 * per-event steps of a slow pinch.
 */
export function pinchScale(startScale: number, start: TouchPair, current: TouchPair): number {
  const d0 = distance(start);
  if (d0 < 1) return startScale;
  return (startScale * distance(current)) / d0;
}

export function midpoint([[x0, y0], [x1, y1]]: TouchPair): [number, number] {
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

/** A touch as the pinch sees it: where it is, WebKit's touchType, and whether it is on this reader. */
export interface TouchPoint {
  clientX: number;
  clientY: number;
  touchType?: string;
  inside: boolean;
}

/**
 * The two fingers of a pinch: exactly two touches on the reader, neither of them the Pencil, and no
 * ink stroke or laser in progress. A palm or finger resting beside the Pencil must not zoom the page
 * under a stroke; touches on other panes don't count.
 */
export function pinchPair(touches: TouchPoint[], inkBusy: boolean): TouchPair | null {
  if (inkBusy) return null;
  const mine = touches.filter((t) => t.inside);
  const [a, b] = mine;
  if (mine.length !== 2 || !a || !b || mine.some((t) => t.touchType === "stylus")) return null;
  return [[a.clientX, a.clientY], [b.clientX, b.clientY]];
}
