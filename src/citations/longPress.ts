/** How long a finger rests on a link before its preview opens. */
export const LONG_PRESS_MS = 500;
/** Moving further than this (CSS px) makes the press a scroll. */
export const LONG_PRESS_SLOP_PX = 10;
/** The click that ends a long press (if the browser sends one) comes within this long and is swallowed. */
export const SWALLOW_CLICK_MS = 1000;

/** Whether a press can preview a link: a finger always, a pen unless an ink tool is on (it draws), never a mouse (it hovers). */
export function pressPreviews(pointerType: string, inkToolOn: boolean): boolean {
  if (pointerType === "touch") return true;
  return pointerType === "pen" && !inkToolOn;
}

/** Whether entering and leaving mean hovering: a finger or pen "leaves" when it lifts, which must not close a preview. */
export function isHoverPointer(pointerType: string): boolean {
  return pointerType === "mouse";
}

/**
 * One press at a time that turns into a long press after LONG_PRESS_MS of resting within LONG_PRESS_SLOP_PX. A second
 * pointer (a pinch) or a cancel ends it. The click the browser may send when that finger lifts is reported by
 * swallowsClick() once, so following the link doesn't undo the preview; any new press clears that.
 */
export class LongPress<T> {
  private pointerId: number | null = null;
  private x = 0;
  private y = 0;
  private timer: number | undefined;
  /** The press fired: it is either still down or has lifted at `liftedAt`. */
  private fired = false;
  private liftedAt: number | null = null;

  constructor(private readonly onPress: (target: T) => void) {}

  down(pointerId: number, x: number, y: number, target: T): void {
    this.fired = false;
    this.liftedAt = null;
    if (this.pointerId !== null) {
      this.cancel();
      return;
    }
    this.pointerId = pointerId;
    this.x = x;
    this.y = y;
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.fired = true;
      this.onPress(target);
    }, LONG_PRESS_MS);
  }

  move(pointerId: number, x: number, y: number): void {
    if (pointerId !== this.pointerId || this.timer === undefined) return;
    if (Math.hypot(x - this.x, y - this.y) > LONG_PRESS_SLOP_PX) this.cancel();
  }

  up(pointerId: number): void {
    if (pointerId !== this.pointerId) return;
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.pointerId = null;
    if (this.fired) this.liftedAt = Date.now();
  }

  cancel(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.pointerId = null;
    this.fired = false;
    this.liftedAt = null;
  }

  swallowsClick(): boolean {
    const swallow = this.fired && this.liftedAt !== null && Date.now() - this.liftedAt <= SWALLOW_CLICK_MS;
    this.fired = false;
    this.liftedAt = null;
    return swallow;
  }
}
