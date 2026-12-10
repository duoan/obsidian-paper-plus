import { setIcon } from "obsidian";
import { fractionsFromPdfRect, type FractionRect, type Viewport } from "./geometry";
import type { Annotation } from "./model";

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

/** Draw one page's annotations. Rects are positioned in % of the page, so zoom needs no redraw. */
export function drawAnnotations(pageDiv: HTMLElement, viewport: Viewport, annotations: Annotation[], onNote: (a: Annotation, el: HTMLElement) => void): void {
  const layer = annotationLayer(pageDiv);
  layer.empty();
  for (const a of annotations) {
    if (a.kind === "note") {
      const rect = a.rects[0];
      if (!rect) continue;
      const el = layer.createDiv({ cls: "pp-annot-note", attr: { "data-ann-id": a.id, "aria-label": a.comment ?? "" } });
      place(el, fractionsFromPdfRect(rect, viewport), a.color);
      setIcon(el, "sticky-note");
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onNote(a, el);
      });
      continue;
    }
    for (const rect of a.rects) {
      const el = layer.createDiv({ cls: `pp-annot pp-annot-${a.kind}`, attr: { "data-ann-id": a.id } });
      place(el, fractionsFromPdfRect(rect, viewport), a.color);
    }
  }
}
