import { setIcon } from "obsidian";
import { fractionsFromPdfRect, type FractionRect, type Viewport } from "./geometry";
import type { Annotation, PdfRect } from "./model";

const pct = (v: number): string => `${(v * 100).toFixed(4)}%`;

function place(el: HTMLElement, f: FractionRect, color: string): void {
  el.setCssProps({ "--pp-l": pct(f.left), "--pp-t": pct(f.top), "--pp-w": pct(f.width), "--pp-h": pct(f.height), "--pp-c": color });
}

/** The page's annotation layer, created between the canvas and the text layer (pdf.js removes it on reset). */
export function annotationLayer(pageDiv: HTMLElement): HTMLDivElement {
  let layer = pageDiv.querySelector<HTMLDivElement>(":scope > .pp-annot-layer");
  if (!layer) {
    layer = createDiv({ cls: "pp-annot-layer" });
    const canvas = pageDiv.querySelector(":scope > .canvasWrapper");
    if (canvas) canvas.after(layer);
    else pageDiv.prepend(layer);
  }
  return layer;
}

/** Place and style a text box's element: at its rect's top-left, its width, in its color and size (scaling with zoom). */
export function placeTextBox(el: HTMLElement, a: Annotation, viewport: Viewport): void {
  const rect = a.rects[0];
  if (rect) place(el, fractionsFromPdfRect(rect, viewport), a.color);
  el.setCssProps({ "--pp-fs": String(a.fontSize ?? 14) });
}

/** Place an annotation's element at a rect (a note or area being dragged). */
export function placeAt(el: HTMLElement, rect: PdfRect, viewport: Viewport): void {
  el.setCssProps(cssFor(fractionsFromPdfRect(rect, viewport)));
}

function cssFor(f: FractionRect): Record<string, string> {
  return { "--pp-l": pct(f.left), "--pp-t": pct(f.top), "--pp-w": pct(f.width), "--pp-h": pct(f.height) };
}

/** The corners of a selected area, where it's resized. */
export const AREA_CORNERS = ["nw", "ne", "sw", "se"] as const;

export interface DrawOptions {
  /** A note's icon was clicked (not dragged). */
  onNote: (a: Annotation, el: HTMLElement, e: MouseEvent) => void;
  /** A text box being edited: kept as it is (and put back if pdf.js re-rendered the page), not drawn from the store. */
  editing?: { id: string; el: HTMLElement } | null;
  /** The selected area: drawn with corner handles, and moved or resized by dragging. */
  selected?: string | null;
}

/** Draw one page's annotations. Rects are positioned in % of the page, so zoom needs no redraw. */
export function drawAnnotations(pageDiv: HTMLElement, viewport: Viewport, annotations: Annotation[], opts: DrawOptions): void {
  const { onNote, editing = null, selected = null } = opts;
  const layer = annotationLayer(pageDiv);
  for (const child of Array.from(layer.children)) if (child !== editing?.el) child.remove();
  if (editing && editing.el.parentElement !== layer) layer.append(editing.el);
  for (const a of annotations) {
    if (a.id === editing?.id) continue;
    if (a.kind === "text") {
      const el = layer.createDiv({ cls: "pp-annot-text", attr: { "data-ann-id": a.id }, text: a.comment ?? "" });
      placeTextBox(el, a, viewport);
      continue;
    }
    if (a.kind === "note") {
      const rect = a.rects[0];
      if (!rect) continue;
      const el = layer.createDiv({ cls: "pp-annot-note", attr: { "data-ann-id": a.id, "aria-label": a.comment ?? "" } });
      place(el, fractionsFromPdfRect(rect, viewport), a.color);
      setIcon(el, "sticky-note");
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onNote(a, el, e);
      });
      continue;
    }
    if (a.kind === "image") {
      const rect = a.rects[0];
      if (!rect) continue;
      const el = layer.createDiv({ cls: "pp-annot pp-annot-image", attr: { "data-ann-id": a.id } });
      el.toggleClass("is-selected", a.id === selected);
      place(el, fractionsFromPdfRect(rect, viewport), a.color);
      for (const corner of AREA_CORNERS) el.createDiv({ cls: `pp-area-handle pp-area-${corner}`, attr: { "data-corner": corner } });
      continue;
    }
    for (const rect of a.rects) {
      const el = layer.createDiv({ cls: `pp-annot pp-annot-${a.kind}`, attr: { "data-ann-id": a.id } });
      place(el, fractionsFromPdfRect(rect, viewport), a.color);
    }
  }
}
