import { laserAlpha } from "./geometry";

const LIFE_MS = 700;

interface LaserPoint {
  x: number;
  y: number;
  t: number;
  /** First point of a new trail (no segment joins it to the previous point). */
  start: boolean;
}

/** A fading pointer trail over the reader; never saved. */
export class Laser {
  private readonly svg: SVGSVGElement;
  private points: LaserPoint[] = [];
  private frame = 0;
  private nextIsStart = true;

  constructor(host: HTMLElement) {
    this.svg = host.createSvg("svg", { cls: "pp-laser" });
  }

  add(clientX: number, clientY: number): void {
    const r = this.svg.getBoundingClientRect();
    this.points.push({ x: clientX - r.left, y: clientY - r.top, t: performance.now(), start: this.nextIsStart });
    this.nextIsStart = false;
    this.schedule();
  }

  end(): void {
    this.nextIsStart = true;
  }

  clear(): void {
    this.points = [];
    this.svg.empty();
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private schedule(): void {
    if (!this.frame) this.frame = window.requestAnimationFrame(() => this.render());
  }

  private render(): void {
    this.frame = 0;
    const now = performance.now();
    this.points = this.points.filter((p) => now - p.t < LIFE_MS);
    this.svg.empty();
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1]!;
      const b = this.points[i]!;
      if (b.start) continue;
      this.svg.createSvg("line", { attr: { x1: a.x, y1: a.y, x2: b.x, y2: b.y, "stroke-opacity": laserAlpha(now - b.t, LIFE_MS).toFixed(3) } });
    }
    const head = this.points.at(-1);
    if (head && !this.nextIsStart) this.svg.createSvg("circle", { attr: { cx: head.x, cy: head.y, r: 4 } });
    if (this.points.length) this.schedule();
  }
}
