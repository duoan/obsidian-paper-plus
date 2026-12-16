import type { PaperView } from "../reader/PaperView";
import { cornerEdges, dragRect, MOVE, pageBounds, type Edges } from "./dragRect";
import { pdfPointFromFraction, type Viewport } from "./geometry";
import { annotationLayer, placeAt } from "./layer";
import type { PdfRect } from "./model";

/** What the mover needs from the annotation controller. */
export interface MoverHost {
  get(id: string): { kind: string; page: number; rects: PdfRect[] } | undefined;
  pageView(page: number): { div?: HTMLElement; viewport?: Viewport } | undefined;
  /** The drag ended somewhere else: save it (one undo step). */
  moveTo(id: string, rect: PdfRect): void;
}

interface Grab {
  pointerId: number;
  id: string;
  pageEl: HTMLElement;
  viewport: Viewport;
  bounds: PdfRect;
  edges: Edges;
  rect: PdfRect;
  now: PdfRect;
  start: [number, number];
  client: [number, number];
  moved: boolean;
}

/** Smallest area side, in PDF points, when resizing (an area needs 4 to be made). */
const MIN_AREA = 8;
/** How far (CSS px) the pointer moves before a press on a note or area becomes a drag rather than a tap. */
const SLOP = 4;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * Drags notes and areas around the page: a note by its icon; an area (once selected, or any area with the Select area
 * tool on) by its inside to move it and by its corner handles to resize it. A press that doesn't move is left to be a
 * click, which opens the annotation as before. Fingers drag notes and a selected area; they scroll everywhere else.
 */
export class AnnotationMover {
  private grab: Grab | null = null;
  /** The click that ends a drag opens nothing. */
  private swallowClick = false;
  private lastDrop = 0;

  constructor(
    private readonly view: PaperView,
    private readonly host: MoverHost,
  ) {
    const c = view.container;
    // Capture phase: before text selection, the Select area tool and the click that would open the annotation.
    view.registerDomEvent(c, "pointerdown", (e) => this.down(e), { capture: true });
    view.registerDomEvent(c, "pointermove", (e) => this.move(e), { capture: true });
    view.registerDomEvent(c, "pointerup", (e) => this.up(e), { capture: true });
    view.registerDomEvent(c, "pointercancel", (e) => this.grab?.pointerId === e.pointerId && this.end(false), { capture: true });
    view.registerDomEvent(
      c,
      "click",
      (e) => {
        if (!this.swallowClick) return;
        this.swallowClick = false;
        e.stopPropagation();
        e.preventDefault();
      },
      { capture: true },
    );
    view.register(view.tools.onChange(() => this.end(false)));
  }

  /**
   * Whether a drag just ended. The click after it can land on the element the drop redrew away (which then still
   * gets it), so the note and page click handlers ask too.
   */
  justDropped(): boolean {
    return Date.now() - this.lastDrop < 500;
  }

  private down(e: PointerEvent): void {
    this.swallowClick = false;
    if (this.grab || e.button !== 0) return;
    const tool = this.view.tools.active;
    if (tool && tool !== "note" && tool !== "text" && tool !== "area") return;
    const target = e.target as Element | null;
    const el = target?.closest<HTMLElement>(".pp-annot-layer .pp-annot-note, .pp-annot-layer .pp-annot-image");
    const id = el?.dataset.annId;
    const a = id ? this.host.get(id) : undefined;
    if (!el || !id || !a?.rects[0]) return;
    if (a.kind === "image") {
      const selected = el.hasClass("is-selected");
      if (!selected && tool !== "area") return;
      if (e.pointerType === "touch" && !selected) return; // a finger scrolls over areas that aren't selected
    }
    const pv = this.host.pageView(a.page);
    if (!pv?.div || !pv.viewport) return;
    const rect = a.rects[0];
    const start = this.point(pv.div, pv.viewport, e);
    const corner = target?.closest(".pp-area-handle");
    e.preventDefault();
    try {
      this.view.container.setPointerCapture(e.pointerId);
    } catch {
      // Already released; the drag still works without capture.
    }
    this.grab = {
      pointerId: e.pointerId,
      id,
      pageEl: pv.div,
      viewport: pv.viewport,
      bounds: pageBounds(pv.viewport),
      edges: corner ? cornerEdges(rect, start) : MOVE,
      rect,
      now: rect,
      start,
      client: [e.clientX, e.clientY],
      moved: false,
    };
  }

  private move(e: PointerEvent): void {
    const g = this.grab;
    if (g?.pointerId !== e.pointerId) return;
    e.preventDefault();
    if (!g.moved && Math.hypot(e.clientX - g.client[0], e.clientY - g.client[1]) < SLOP) return;
    g.moved = true;
    const [x, y] = this.point(g.pageEl, g.viewport, e);
    g.now = dragRect(g.rect, g.edges, x - g.start[0], y - g.start[1], g.bounds, MIN_AREA);
    // Found again each time: a redraw (sync, zoom) may have replaced the element.
    for (const el of Array.from(annotationLayer(g.pageEl).querySelectorAll<HTMLElement>(`[data-ann-id="${g.id}"]`))) {
      el.addClass("is-dragging");
      placeAt(el, g.now, g.viewport);
    }
  }

  private up(e: PointerEvent): void {
    const g = this.grab;
    if (g?.pointerId !== e.pointerId) return;
    if (g.moved) e.preventDefault();
    this.end(g.moved);
  }

  /** Finish the drag; `save` keeps where it ended (else it goes back). */
  private end(save: boolean): void {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    if (this.view.container.hasPointerCapture(g.pointerId)) this.view.container.releasePointerCapture(g.pointerId);
    for (const el of Array.from(annotationLayer(g.pageEl).querySelectorAll<HTMLElement>(`[data-ann-id="${g.id}"]`))) {
      el.removeClass("is-dragging");
      if (!save) placeAt(el, g.rect, g.viewport);
    }
    if (!g.moved) return;
    this.swallowClick = save;
    this.lastDrop = Date.now();
    if (save && g.now.some((v, i) => v !== g.rect[i])) this.host.moveTo(g.id, g.now);
  }

  /** The pointer in the page's PDF space. */
  private point(pageEl: HTMLElement, viewport: Viewport, e: PointerEvent): [number, number] {
    const box = annotationLayer(pageEl).getBoundingClientRect();
    return pdfPointFromFraction(clamp01((e.clientX - box.left) / box.width), clamp01((e.clientY - box.top) / box.height), viewport);
  }
}
