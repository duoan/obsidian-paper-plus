import type { PaperView } from "../reader/PaperView";
import { areaFromPoints } from "./areaImage";
import { pdfPointFromFraction, type Viewport } from "./geometry";
import type { PdfRect } from "./model";

interface Drag {
  pointerId: number;
  page: number;
  pageEl: HTMLElement;
  viewport: Viewport;
  /** Where the drag started, as fractions of the page. */
  start: [number, number];
  end: [number, number];
  live: HTMLDivElement;
}

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const pct = (v: number): string => `${(v * 100).toFixed(4)}%`;

/** The Area tool: a mouse or Pencil drag on a page draws a rectangle around a figure, table or equation. */
export class AreaTool {
  private drag: Drag | null = null;

  constructor(
    private readonly view: PaperView,
    private readonly pageViewport: (page: number) => Viewport | undefined,
    private readonly onArea: (page: number, rect: PdfRect) => void,
  ) {
    const c = view.container;
    // Capture phase: before text selection and links.
    view.registerDomEvent(c, "pointerdown", (e) => this.down(e), { capture: true });
    view.registerDomEvent(c, "pointermove", (e) => this.move(e), { capture: true });
    view.registerDomEvent(c, "pointerup", (e) => this.up(e), { capture: true });
    view.registerDomEvent(c, "pointercancel", (e) => this.drag?.pointerId === e.pointerId && this.end(), { capture: true });
    view.register(view.tools.onChange(() => this.end()));
  }

  private fraction(d: Drag, e: PointerEvent): [number, number] {
    const box = d.pageEl.getBoundingClientRect();
    return [clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height)];
  }

  private down(e: PointerEvent): void {
    // Fingers scroll; a mouse or Pencil draws.
    if (this.view.tools.active !== "area" || (e.pointerType !== "mouse" && e.pointerType !== "pen") || e.button !== 0 || this.drag) return;
    // A press on an area moves or resizes it (AnnotationMover); a new area starts outside the others.
    if ((e.target as Element | null)?.closest(".pp-annot-image")) return;
    const pageEl = (e.target as Element | null)?.closest<HTMLElement>(".page");
    const page = Number(pageEl?.dataset.pageNumber);
    const viewport = page ? this.pageViewport(page) : undefined;
    if (!pageEl || !viewport || pageEl.getBoundingClientRect().width <= 0) return;
    e.preventDefault();
    try {
      this.view.container.setPointerCapture(e.pointerId);
    } catch {
      // Already released; the drag still works without capture.
    }
    const live = pageEl.createDiv({ cls: "pp-area-live" });
    const d: Drag = { pointerId: e.pointerId, page, pageEl, viewport, start: [0, 0], end: [0, 0], live };
    d.start = d.end = this.fraction(d, e);
    this.drag = d;
    this.show(d);
  }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (d?.pointerId !== e.pointerId) return;
    e.preventDefault();
    d.end = this.fraction(d, e);
    this.show(d);
  }

  private up(e: PointerEvent): void {
    const d = this.drag;
    if (d?.pointerId !== e.pointerId) return;
    e.preventDefault();
    d.end = this.fraction(d, e);
    this.end();
    const rect = areaFromPoints(pdfPointFromFraction(...d.start, d.viewport), pdfPointFromFraction(...d.end, d.viewport));
    if (rect) this.onArea(d.page, rect);
  }

  private show(d: Drag): void {
    const [x0, y0] = d.start;
    const [x1, y1] = d.end;
    d.live.setCssProps({
      "--pp-l": pct(Math.min(x0, x1)),
      "--pp-t": pct(Math.min(y0, y1)),
      "--pp-w": pct(Math.abs(x1 - x0)),
      "--pp-h": pct(Math.abs(y1 - y0)),
      "--pp-c": "var(--interactive-accent)",
    });
  }

  private end(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    d.live.remove();
    if (this.view.container.hasPointerCapture(d.pointerId)) this.view.container.releasePointerCapture(d.pointerId);
  }
}
