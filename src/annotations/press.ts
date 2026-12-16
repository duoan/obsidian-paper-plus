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

/** How far (CSS px) a click may land from where a press ended and still be that press's click. */
const CLICK_SLOP = 16;

/**
 * The browser's own click after a press on a note or area isn't to be trusted: with the pointer captured it goes to
 * the container, and iPad may send none after a prevented pointerdown. So the press opens the annotation itself, and
 * its click is eaten: the first one within 400 ms at the spot where the press ended. A tap elsewhere right after is
 * not, and a click that never comes can't eat a later one.
 */
export class ClickGuard {
  private armed: { until: number; x: number; y: number } | null = null;

  arm(now: number, x: number, y: number, ms = 400): void {
    this.armed = { until: now + ms, x, y };
  }

  /** Whether this click is the press's own; if so it's used up. */
  swallows(now: number, x: number, y: number): boolean {
    const a = this.armed;
    if (!a || now >= a.until || Math.hypot(x - a.x, y - a.y) > CLICK_SLOP) return false;
    this.armed = null;
    return true;
  }
}

/** How long after a lift a click is taken to be that lift's own (the mouse sends both). */
const LIFT_CLICK_MS = 600;

/**
 * A button in a bar that must not take focus or the text selection (its pointerdown is prevented). iPad may then send
 * no click, so it acts when a press on it is lifted; the click a mouse sends after that is ignored, and a click with no
 * press (the keyboard) acts.
 */
export class BarPress {
  private pressed: number | null = null;
  private liftedAt = -Infinity;

  down(pointerId: number): void {
    this.pressed = pointerId;
  }

  cancel(): void {
    this.pressed = null;
  }

  /** The pointer lifted over the button: whether the button acts. */
  up(pointerId: number, now: number): boolean {
    if (this.pressed !== pointerId) return false;
    this.pressed = null;
    this.liftedAt = now;
    return true;
  }

  /** A click on the button: whether it acts (not if a lift just did). */
  click(now: number): boolean {
    const fromLift = now - this.liftedAt < LIFT_CLICK_MS;
    this.liftedAt = -Infinity;
    return !fromLift;
  }
}

/** Wire a bar button: `act` runs once per press (lift or keyboard click), and the button never takes focus. */
export function onBarPress(button: HTMLElement, act: () => void): void {
  const p = new BarPress();
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (e.button === 0) p.down(e.pointerId);
  });
  button.addEventListener("pointercancel", () => p.cancel());
  button.addEventListener("pointerleave", () => p.cancel());
  button.addEventListener("pointerup", (e) => {
    if (p.up(e.pointerId, Date.now())) act();
  });
  button.addEventListener("click", () => {
    if (p.click(Date.now())) act();
  });
}
