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
