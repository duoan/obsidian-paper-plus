import type { PaperView } from "../reader/PaperView";
import { cornerEdges, dragRect, MOVE, pageBounds, type Edges } from "./dragRect";
import { pdfPointFromFraction, type Viewport } from "./geometry";
import { annotationLayer, placeAt } from "./layer";
import type { PdfRect } from "./model";
import { ClickGuard, Press } from "./press";

/** What the mover needs from the annotation controller. */
export interface MoverHost {
  get(id: string): { kind: string; page: number; rects: PdfRect[] } | undefined;
  pageView(page: number): { div?: HTMLElement; viewport?: Viewport } | undefined;
  /** The drag ended somewhere else: save it (one undo step). */
  moveTo(id: string, rect: PdfRect): void;
  /** A press that didn't move: open the annotation (its comment, colors, delete). */
  tap(id: string, at: { x: number; y: number }): void;
  /** A press became a drag (an open editor closes, so its comment is its own undo step). */
  dragStarted(id: string): void;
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
  press: Press;
}

/** Smallest area side, in PDF points, when resizing (an area needs 4 to be made). */
const MIN_AREA = 8;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * Drags notes and areas around the page: a note by its icon; an area (once selected, or any area with the Select area
 * tool on) by its inside to move it and by its corner handles to resize it. A press that doesn't move is a tap, which
 * opens the annotation; the browser's click after a press is eaten (see ClickGuard). Fingers drag notes and a selected
 * area; they scroll everywhere else.
 */
export class AnnotationMover {
  private grab: Grab | null = null;
  private readonly clicks = new ClickGuard();
  /** Fingers on the screen: a second one means a pinch, not a drag. */
  private readonly touches = new Set<number>();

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
        if (!this.clicks.swallows(Date.now(), e.clientX, e.clientY)) return;
        e.stopPropagation();
        e.preventDefault();
      },
      { capture: true },
    );
    view.register(view.tools.onChange(() => this.end(false)));
    // Fingers are counted on the whole window: a pinch's second finger may land off the page.
    view.registerDomEvent(activeDocument, "pointerdown", (e) => this.finger(e), { capture: true });
    const lift = (e: PointerEvent): void => {
      this.touches.delete(e.pointerId);
    };
    view.registerDomEvent(activeDocument, "pointerup", lift, { capture: true });
    view.registerDomEvent(activeDocument, "pointercancel", lift, { capture: true });
  }

  /**
   * Whether a press on a note or area just ended. Its click can land on the element a drop redrew away (which then
   * still gets it), so the note and page click handlers ask too.
   */
  justPressed(e: MouseEvent): boolean {
    return this.clicks.swallows(Date.now(), e.clientX, e.clientY);
  }

  /** A finger came down anywhere. A second one means a pinch or a two-finger scroll: a drag goes back. */
  private finger(e: PointerEvent): void {
    if (e.pointerType !== "touch") return;
    // The first finger of a touch is the primary pointer: no other finger is down then (whatever was missed).
    if (e.isPrimary) this.touches.clear();
    this.touches.add(e.pointerId);
    const g = this.grab;
    if (g && g.pointerId !== e.pointerId) {
      g.press.cancel();
      this.restore(g);
    }
  }

  private down(e: PointerEvent): void {
    // Not while another finger is down (a pinch).
    if (e.pointerType === "touch" && [...this.touches].some((id) => id !== e.pointerId)) return;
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
      press: new Press(e.clientX, e.clientY),
    };
  }

  private move(e: PointerEvent): void {
    const g = this.grab;
    if (g?.pointerId !== e.pointerId) return;
    e.preventDefault();
    const wasDrag = g.press.end() === "drag";
    if (!g.press.move(e.clientX, e.clientY)) return;
    if (!wasDrag) this.host.dragStarted(g.id);
    const [x, y] = this.point(g.pageEl, g.viewport, e);
    g.now = dragRect(g.rect, g.edges, x - g.start[0], y - g.start[1], g.bounds, MIN_AREA);
    for (const el of this.elements(g)) {
      el.addClass("is-dragging");
      placeAt(el, g.now, g.viewport);
    }
  }

  private up(e: PointerEvent): void {
    const g = this.grab;
    if (g?.pointerId !== e.pointerId) return;
    e.preventDefault();
    const outcome = g.press.end();
    this.end(outcome === "drag", { x: e.clientX, y: e.clientY });
    if (outcome === "tap") this.host.tap(g.id, { x: e.clientX, y: e.clientY });
  }

  /** Finish the drag; `save` keeps where it ended (else it goes back). `at`: where it was lifted, if it was. */
  private end(save: boolean, at?: { x: number; y: number }): void {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    if (this.view.container.hasPointerCapture(g.pointerId)) this.view.container.releasePointerCapture(g.pointerId);
    if (!save) this.restore(g);
    for (const el of this.elements(g)) el.removeClass("is-dragging");
    if (at) this.clicks.arm(Date.now(), at.x, at.y);
    if (g.press.end() !== "drag") return;
    if (save && g.now.some((v, i) => v !== g.rect[i])) this.host.moveTo(g.id, g.now);
  }

  /** The note's or area's elements (found again each time: a redraw may have replaced them). */
  private elements(g: Grab): HTMLElement[] {
    return Array.from(annotationLayer(g.pageEl).querySelectorAll<HTMLElement>(`[data-ann-id="${g.id}"]`));
  }

  /** Put a dragged note or area back where it was. */
  private restore(g: Grab): void {
    for (const el of this.elements(g)) placeAt(el, g.rect, g.viewport);
  }

  /** The pointer in the page's PDF space. */
  private point(pageEl: HTMLElement, viewport: Viewport, e: PointerEvent): [number, number] {
    const box = annotationLayer(pageEl).getBoundingClientRect();
    return pdfPointFromFraction(clamp01((e.clientX - box.left) / box.width), clamp01((e.clientY - box.top) / box.height), viewport);
  }
}
