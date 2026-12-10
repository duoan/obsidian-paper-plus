import { pdfPointFromFraction, type Viewport } from "../annotations/geometry";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { newId } from "../store/log";
import { clampToBox, simplifyPoints, strokeHit, strokeOutlinePath, svgTransform } from "./geometry";
import { Laser } from "./laser";
import type { InkTool, Stroke } from "./model";

export type ActiveTool = InkTool | "eraser" | "laser";

/** Width presets in PDF points (thin, medium, thick). */
export const WIDTH_PRESETS: Record<InkTool, number[]> = { pen: [1, 1.5, 2.5], highlighter: [6, 10, 16] };
const HIGHLIGHTER_OPACITY = 0.35;
/** Eraser reach on screen, in CSS px. */
const ERASER_PX = 6;

/** Whether this pointer draws with this tool: mouse and pen do, fingers never (they scroll). */
export function drawsWith(pointerType: string, tool: ActiveTool | null): boolean {
  return tool !== null && (pointerType === "mouse" || pointerType === "pen");
}

/**
 * Whether a touch must not scroll or zoom the page (on iOS only preventDefault on touch events stops
 * WebKit's panning; pointer events can't). Mid-stroke nothing scrolls, so a resting palm can't move
 * the page under the Pencil; otherwise only an all-Pencil touch with an ink tool on is held back,
 * and fingers keep scrolling. touchTypes are WebKit's Touch.touchType ("stylus" or "direct").
 */
export function blocksNativePan(touchTypes: string[], toolActive: boolean, drawing: boolean): boolean {
  if (drawing) return true;
  return toolActive && touchTypes.length > 0 && touchTypes.every((t) => t === "stylus");
}

/** Pen pressure as reported, else the neutral 0.5 (mouse, or a pen reporting 0). */
export function inputPressure(pointerType: string, pressure: number): number {
  if (pointerType !== "pen" || !(pressure > 0)) return 0.5;
  return Math.min(1, pressure);
}

/** The input samples a pointermove carries: its coalesced events, or itself when there are none. */
export function pointerSamples(e: PointerEvent): PointerEvent[] {
  const list = e.getCoalescedEvents?.() ?? [];
  return list.length ? list : [e];
}

export function inkWidth(tool: InkTool, index: number): number {
  const presets = WIDTH_PRESETS[tool];
  return presets[index] ?? presets[1] ?? 1;
}

interface PageViewLike {
  div?: HTMLElement;
  viewport?: Viewport & { viewBox: number[]; clone(opts: { scale: number }): Viewport };
}

interface Gesture {
  pointerId: number;
  tool: InkTool | "eraser";
  page: number;
  pv: Required<PageViewLike>;
  box: DOMRect;
  points: Array<[number, number, number]>;
  live: SVGSVGElement | null;
  livePath: SVGPathElement | null;
  erased: Set<string>;
  frame: number;
}

/** The active ink tool and the pointer input that draws, erases or points with it. */
export class InkTools {
  tool: ActiveTool | null = null;
  private gesture: Gesture | null = null;
  /** The pointer drawing the laser trail (anywhere over the reader, not only on pages). */
  private laserPointer: number | null = null;
  private readonly laser: Laser;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
  ) {
    this.laser = new Laser(view.container.parentElement ?? view.contentEl);
    const c = view.container;
    // Capture phase: before text selection, links and the annotation click handler.
    view.registerDomEvent(c, "pointerdown", (e) => this.down(e), { capture: true });
    view.registerDomEvent(c, "pointermove", (e) => this.move(e), { capture: true });
    view.registerDomEvent(c, "pointerup", (e) => this.up(e, false), { capture: true });
    view.registerDomEvent(c, "pointercancel", (e) => this.up(e, true), { capture: true });
    view.registerDomEvent(c, "pointerleave", () => this.laser.hover(null));
    const holdPan = (e: TouchEvent): void => {
      const mine = Array.from(e.touches).filter((t) => c.contains(t.target as Node | null));
      const types = mine.map((t) => (t as Touch & { touchType?: string }).touchType ?? "direct");
      if (blocksNativePan(types, this.tool !== null, this.busy)) e.preventDefault();
    };
    view.registerDomEvent(c, "touchstart", holdPan, { passive: false });
    view.registerDomEvent(c, "touchmove", holdPan, { passive: false });
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape" && this.tool) this.setTool(null);
    });
  }

  /** A stroke, an erase or the laser is in progress. */
  get busy(): boolean {
    return this.gesture !== null || this.laserPointer !== null;
  }

  setTool(tool: ActiveTool | null): void {
    this.cancel();
    this.tool = tool;
    const c = this.view.container;
    c.toggleClass("pp-tool-ink", tool !== null);
    c.toggleClass("pp-tool-eraser", tool === "eraser");
    c.toggleClass("pp-tool-laser", tool === "laser");
    if (tool && this.view.annotations?.noteTool) this.view.annotations.setNoteTool(false);
    this.view.toolbar.updateInkTool(tool);
  }

  /** Toolbar: pick a tool, or turn it off when it's already on. */
  toggle(tool: ActiveTool): void {
    this.setTool(this.tool === tool ? null : tool);
  }

  /** Color and width for a drawing tool, from the remembered choices. */
  style(tool: InkTool): { color: string; width: number; opacity: number } {
    const choice = this.plugin.settings.ink[tool];
    const palette = this.plugin.settings.palette;
    return {
      color: palette[choice.color]?.color ?? palette[0]?.color ?? "#2ea8e5",
      width: inkWidth(tool, choice.width),
      opacity: tool === "highlighter" ? HIGHLIGHTER_OPACITY : 1,
    };
  }

  private down(e: PointerEvent): void {
    const tool = this.tool;
    if (!tool || !drawsWith(e.pointerType, tool) || e.button !== 0 || this.gesture || this.laserPointer !== null) return;
    if (tool === "laser") {
      if (e.target === this.view.container) return; // the scroll bar
      e.preventDefault();
      e.stopPropagation();
      this.capture(e.pointerId);
      this.laserPointer = e.pointerId;
      this.laser.add(e.clientX, e.clientY);
      return;
    }
    const pageEl = (e.target as Element | null)?.closest<HTMLElement>(".page");
    const page = Number(pageEl?.dataset.pageNumber);
    const pv = page ? (this.view.ink?.pageView(page) as PageViewLike | undefined) : undefined;
    if (!pv?.div || !pv.viewport) return;
    e.preventDefault();
    e.stopPropagation();
    this.capture(e.pointerId);
    const box = (pv.div.querySelector(":scope > .canvasWrapper") ?? pv.div).getBoundingClientRect();
    this.gesture = { pointerId: e.pointerId, tool, page, pv: pv as Required<PageViewLike>, box, points: [], live: null, livePath: null, erased: new Set(), frame: 0 };
    this.handle(e);
  }

  private move(e: PointerEvent): void {
    if (this.laserPointer === e.pointerId) {
      e.preventDefault();
      for (const ev of pointerSamples(e)) this.laser.add(ev.clientX, ev.clientY);
      return;
    }
    if (this.tool === "laser" && !this.gesture && this.laserPointer === null && drawsWith(e.pointerType, "laser")) {
      this.laser.hover(e.clientX, e.clientY); // show where the dot will be
      return;
    }
    if (this.gesture?.pointerId !== e.pointerId) return;
    e.preventDefault();
    for (const ev of pointerSamples(e)) this.handle(ev);
  }

  private up(e: PointerEvent, cancelled: boolean): void {
    if (this.laserPointer === e.pointerId) {
      this.release(e.pointerId);
      this.laserPointer = null;
      this.laser.end();
      return;
    }
    const g = this.gesture;
    if (g?.pointerId !== e.pointerId) return;
    e.preventDefault();
    this.release(e.pointerId);
    this.gesture = null;
    window.cancelAnimationFrame(g.frame);
    g.live?.remove();
    if (cancelled) return this.view.ink?.redrawAll();
    if (g.tool === "eraser") {
      if (g.erased.size) this.view.ink?.erase([...g.erased]);
      return;
    }
    if (!g.points.length) return;
    const style = this.style(g.tool);
    this.view.ink?.add({
      id: newId(),
      ts: 0,
      page: g.page,
      tool: g.tool,
      ...style,
      points: simplifyPoints(g.points),
      created: Date.now(),
      author: this.plugin.deviceId,
    });
  }

  private cancel(): void {
    this.laserPointer = null;
    this.laser.clear();
    const g = this.gesture;
    if (!g) return;
    this.gesture = null;
    window.cancelAnimationFrame(g.frame);
    g.live?.remove();
    this.view.ink?.redrawAll();
  }

  private capture(pointerId: number): void {
    try {
      this.view.container.setPointerCapture(pointerId);
    } catch {
      // The pointer is already gone (released before we got here); drawing still works without capture.
    }
  }

  private release(pointerId: number): void {
    if (this.view.container.hasPointerCapture(pointerId)) this.view.container.releasePointerCapture(pointerId);
  }

  /** One input sample: add to the stroke, erase what it touches, or extend the laser trail. */
  private handle(e: PointerEvent): void {
    const g = this.gesture;
    if (!g) return;
    const vp = g.pv.viewport;
    const [x, y] = pdfPointFromFraction((e.clientX - g.box.left) / g.box.width, (e.clientY - g.box.top) / g.box.height, vp);
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = vp.viewBox;
    const point = clampToBox([x, y, inputPressure(e.pointerType, e.pressure)], [x0, y0, x1, y1]);
    if (g.tool === "eraser") return this.eraseAt(g, point);
    g.points.push(point);
    if (!g.frame) g.frame = window.requestAnimationFrame(() => this.drawLive(g));
  }

  private eraseAt(g: Gesture, point: [number, number, number]): void {
    const vp1 = g.pv.viewport.clone({ scale: 1 });
    const radius = (ERASER_PX * vp1.width) / g.box.width;
    for (const s of this.view.ink?.all() ?? []) {
      if (s.page !== g.page || g.erased.has(s.id) || !strokeHit(s, [point[0], point[1]], radius)) continue;
      g.erased.add(s.id);
      g.pv.div.querySelector(`[data-ink-id="${s.id}"]`)?.addClass("is-erasing");
    }
  }

  /** The stroke being drawn, on its own layer so store redraws don't remove it. */
  private drawLive(g: Gesture): void {
    g.frame = 0;
    if (this.gesture !== g || g.tool === "eraser") return;
    if (!g.live || !g.live.isConnected) {
      const vp1 = g.pv.viewport.clone({ scale: 1 });
      g.live = g.pv.div.createSvg("svg", { cls: "pp-ink-live", attr: { viewBox: `0 0 ${vp1.width} ${vp1.height}`, preserveAspectRatio: "none" } });
      const group = g.live.createSvg("g", { attr: { transform: svgTransform(vp1) } });
      const style = this.style(g.tool);
      g.livePath = group.createSvg("path", { cls: ["pp-ink", `pp-ink-${g.tool}`], attr: { fill: style.color, "fill-opacity": style.opacity } });
    }
    const style = this.style(g.tool);
    const preview: Stroke = { id: "live", ts: 0, page: g.page, tool: g.tool, ...style, points: g.points, created: 0, author: "" };
    g.livePath?.setAttribute("d", strokeOutlinePath(preview));
  }
}
