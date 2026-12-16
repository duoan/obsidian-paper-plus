/** How far (CSS px) a press on a note or area moves before it's a drag rather than a tap. */
export const SLOP = 4;

/** A press on a note or area: a tap until it has moved SLOP px, then a drag for good, unless cancelled. */
export class Press {
  private moved = false;
  private cancelled = false;

  constructor(
    readonly x: number,
    readonly y: number,
  ) {}

  /** The pointer moved; returns whether this is a drag now. */
  move(x: number, y: number): boolean {
    if (this.cancelled) return false;
    if (!this.moved && Math.hypot(x - this.x, y - this.y) >= SLOP) this.moved = true;
    return this.moved;
  }

  /** Another finger came down (a pinch): this press is neither a tap nor a drag any more. */
  cancel(): void {
    this.cancelled = true;
  }

  end(): "tap" | "drag" | "cancel" {
    if (this.cancelled) return "cancel";
    return this.moved ? "drag" : "tap";
  }
}

/**
 * The browser's own click after a press on a note or area isn't to be trusted: with the pointer captured it goes to
 * the container, and iPad sends none after a prevented pointerdown. So the press opens the annotation itself, and any
 * click shortly after it is eaten. A time window, not a flag, so a click that never comes can't eat a later one.
 */
export class ClickGuard {
  private until = 0;

  arm(now: number, ms = 400): void {
    this.until = now + ms;
  }

  swallows(now: number): boolean {
    return now < this.until;
  }
}
