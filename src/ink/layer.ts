import type { Viewport } from "../annotations/geometry";
import { strokeOutlinePath, svgTransform } from "./geometry";
import type { Stroke } from "./model";

/** Outline paths by stroke version; PDF-space paths don't depend on zoom, so they are computed once. */
const paths = new Map<string, string>();
const MAX_CACHED = 5000;

function pathFor(s: Stroke): string {
  const key = `${s.id}:${s.ts}`;
  let d = paths.get(key);
  if (d === undefined) {
    if (paths.size >= MAX_CACHED) paths.clear();
    d = strokeOutlinePath(s);
    paths.set(key, d);
  }
  return d;
}

/** The page's ink layer: an SVG above the highlights and below the text layer (pdf.js removes it on reset). */
export function inkLayer(pageDiv: HTMLElement): SVGSVGElement {
  let svg = pageDiv.querySelector<SVGSVGElement>(":scope > svg.pp-ink-layer");
  if (!svg) {
    svg = createSvg("svg", { cls: "pp-ink-layer", attr: { preserveAspectRatio: "none" } });
    const after = pageDiv.querySelector(":scope > .pp-annot-layer") ?? pageDiv.querySelector(":scope > .canvasWrapper");
    if (after) after.after(svg);
    else pageDiv.prepend(svg);
  }
  return svg;
}

/**
 * Draw one page's strokes. `vp1` is the page's viewport at scale 1: the SVG's viewBox is that box and
 * its transform maps PDF space into it, so the layer scales with the page at any zoom.
 */
export function drawInk(pageDiv: HTMLElement, vp1: Viewport, strokes: Stroke[]): void {
  const svg = inkLayer(pageDiv);
  svg.setAttribute("viewBox", `0 0 ${vp1.width} ${vp1.height}`);
  svg.empty();
  const g = svg.createSvg("g", { attr: { transform: svgTransform(vp1) } });
  for (const s of strokes) {
    g.createSvg("path", {
      cls: ["pp-ink", `pp-ink-${s.tool}`],
      attr: { d: pathFor(s), fill: s.color, "fill-opacity": s.opacity, "data-ink-id": s.id },
    });
  }
}
