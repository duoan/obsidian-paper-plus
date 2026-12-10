import { laserAlpha } from "./geometry";

const LIFE_MS = 700;

export interface LaserPoint {
  x: number;
  y: number;
  t: number;
  /** First point of a new trail (no segment joins it to the previous point). */
  start: boolean;
}

export interface LaserFrame {
  /** Points still worth keeping. */
  points: LaserPoint[];
  segments: Array<{ x1: number; y1: number; x2: number; y2: number; alpha: number }>;
  /** Where the red dot is: the pointer while pressed, else the hover position, else nowhere. */
  head: { x: number; y: number } | null;
}

/** One frame of the laser: the trail fades over `life` ms, but the dot stays while the button is held. */
export function laserFrame(points: LaserPoint[], now: number, opts: { life: number; holding: boolean; hover: { x: number; y: number } | null }): LaserFrame {
  const last = points.at(-1);
  const kept = points.filter((p) => now - p.t < opts.life || (opts.holding && p === last));
  const segments: LaserFrame["segments"] = [];
  for (let i = 1; i < kept.length; i++) {
    const a = kept[i - 1];
    const b = kept[i];
    if (!a || !b || b.start) continue;
    segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, alpha: laserAlpha(now - b.t, opts.life) });
  }
  const head = opts.holding && last ? { x: last.x, y: last.y } : opts.hover;
  return { points: kept, segments, head };
}

/** A fading pointer trail over the reader; never saved. */
export class Laser {
  private readonly svg: SVGSVGElement;
  private points: LaserPoint[] = [];
  private hoverAt: { x: number; y: number } | null = null;
  private holding = false;
  private frame = 0;

  constructor(host: HTMLElement) {
    this.svg = host.createSvg("svg", { cls: "pp-laser" });
  }

  /** The button is down and the pointer is here. */
  add(clientX: number, clientY: number): void {
    const { x, y } = this.local(clientX, clientY);
    this.points.push({ x, y, t: performance.now(), start: !this.holding });
    this.holding = true;
    this.schedule();
  }

  end(): void {
    this.holding = false;
    this.schedule();
  }

  /** The pointer moved with no button down (null: it left the reader). */
  hover(clientX: number | null, clientY = 0): void {
    this.hoverAt = clientX === null ? null : this.local(clientX, clientY);
    this.schedule();
  }

  clear(): void {
    this.points = [];
    this.hoverAt = null;
    this.holding = false;
    this.svg.empty();
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private local(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.svg.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  }

  private schedule(): void {
    if (!this.frame) this.frame = window.requestAnimationFrame(() => this.render());
  }

  private render(): void {
    this.frame = 0;
    const f = laserFrame(this.points, performance.now(), { life: LIFE_MS, holding: this.holding, hover: this.hoverAt });
    this.points = f.points;
    this.svg.empty();
    for (const s of f.segments) {
      this.svg.createSvg("line", { attr: { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, "stroke-opacity": s.alpha.toFixed(3) } });
    }
    if (f.head) this.svg.createSvg("circle", { attr: { cx: f.head.x, cy: f.head.y, r: 4 } });
    if (f.segments.length) this.schedule(); // keep fading; a still dot needs no frames
  }
}
