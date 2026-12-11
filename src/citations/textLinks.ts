import type { PDFPageProxy } from "pdfjs-dist";
import type { PaperView } from "../reader/PaperView";
import { matchCitation, type BibEntry, type Bibliography } from "./bibliography";
import { destFromHref, type Dest } from "./click";
import { isInReferencesRegion, type RefRegion } from "./detect";
import { authorYearMarkers, numericMarkers } from "./markers";

/** The layer of links over citations found in the text, one per page, above pdf.js's text and link layers. */
const LAYER = "pp-text-cites";
/** Links in it, for the link preview (they're built like pdf.js's own). */
export const TEXT_LINK_SELECTOR = `.${LAYER} .linkAnnotation > a[href^='#']`;

/** The reference list of a PDF whose citations aren't links, and where it is. */
export interface TextBibliography {
  bib: Bibliography;
  region: RefRegion;
}

export interface PlannedLink {
  /** Offsets into the page's text. */
  start: number;
  end: number;
  dest: unknown[];
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Viewport = ReturnType<PDFPageProxy["getViewport"]>;

interface PageViewLike {
  id: number;
  div?: HTMLDivElement;
  viewport?: Viewport;
  textLayer?: { div?: HTMLDivElement } | null;
}

/** An entry as a link destination: its page and the top-left of its first line, like hyperref's. */
function entryDest(e: BibEntry): unknown[] {
  return [e.page - 1, { name: "XYZ" }, e.x, e.top, null];
}

/** The citations in a page's text that name an entry of the list, each with that entry as its destination. */
export function planLinks(raw: string, bib: Bibliography): PlannedLink[] {
  const markers = bib.style === "numeric" ? numericMarkers(raw) : authorYearMarkers(raw, (key) => matchCitation(bib, key) !== null);
  return markers.flatMap((m) => {
    const entry = matchCitation(bib, m.key);
    return entry ? [{ start: m.start, end: m.end, dest: entryDest(entry) }] : [];
  });
}

/**
 * A citation's client rects as boxes in fractions of `frame` (the text layer), so they hold at any zoom. Pieces on
 * one line (one per text span) join into one box; empty rects (line breaks) are dropped.
 */
export function linkBoxes(rects: Rect[], frame: Rect): Rect[] {
  const lines: Array<{ left: number; top: number; right: number; bottom: number }> = [];
  for (const r of rects) {
    if (r.width < 0.5 || r.height < 0.5) continue;
    const box = { left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height };
    const line = lines.find((l) => {
      const overlap = Math.min(l.bottom, box.bottom) - Math.max(l.top, box.top);
      const gap = Math.max(box.left - l.right, l.left - box.right);
      return overlap >= 0.5 * Math.min(l.bottom - l.top, r.height) && gap <= 0.5 * r.height;
    });
    if (!line) lines.push(box);
    else Object.assign(line, { left: Math.min(line.left, box.left), top: Math.min(line.top, box.top), right: Math.max(line.right, box.right), bottom: Math.max(line.bottom, box.bottom) });
  }
  return lines.map((l) => ({
    left: (l.left - frame.left) / frame.width,
    top: (l.top - frame.top) / frame.height,
    width: (l.right - l.left) / frame.width,
    height: (l.bottom - l.top) / frame.height,
  }));
}

/** The text layer's text as pdf.js laid it out (a line break for each <br>), and where each text node starts in it. */
function layerText(div: HTMLElement): { raw: string; nodes: Array<{ node: Text; start: number }> } {
  let raw = "";
  const nodes: Array<{ node: Text; start: number }> = [];
  const walk = (parent: Node): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        nodes.push({ node: child as Text, start: raw.length });
        raw += child.textContent ?? "";
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (el.tagName === "BR") raw += "\n";
        else if (!el.classList.contains("endOfContent")) walk(el);
      }
    }
  };
  walk(div);
  return { raw, nodes };
}

/** The text node and offset at a position in the layer's text (`end`: the position just after a character). */
function pointAt(nodes: Array<{ node: Text; start: number }>, pos: number, end: boolean): { node: Text; offset: number } | null {
  for (const { node, start } of nodes) {
    const length = node.length;
    if (end ? pos > start && pos <= start + length : pos >= start && pos < start + length) return { node, offset: pos - start };
  }
  return null;
}

interface PlacedLink {
  href: string;
  boxes: Rect[];
}

const pct = (v: number): string => `${(v * 100).toFixed(4)}%`;

/**
 * Links over the citations in the text of a PDF that has none ("[12]", "(Gehring et al., 2016)"): each goes to its
 * entry in the reference list, looks and behaves like a pdf.js link (click, modifier click, hover preview), and is
 * measured once per page and redrawn whenever pdf.js rebuilds the page.
 */
export class TextCitations {
  private readonly pages = new Map<number, PlacedLink[]>();
  /** Bumped by reset, so work for the previous document is dropped. */
  private generation = 0;

  constructor(
    private readonly view: PaperView,
    private readonly bibliography: () => Promise<TextBibliography | null>,
    private readonly follow: (dest: Dest) => void,
  ) {
    const onPage = ({ source }: { source: PageViewLike }): void => void this.draw(source);
    const onRotate = (): void => this.pages.clear();
    view.eventBus.on("textlayerrendered", onPage);
    view.eventBus.on("pagerendered", onPage);
    view.eventBus.on("rotationchanging", onRotate);
    view.register(() => {
      view.eventBus.off("textlayerrendered", onPage);
      view.eventBus.off("pagerendered", onPage);
      view.eventBus.off("rotationchanging", onRotate);
    });
    view.registerDomEvent(view.container, "click", (e) => {
      const anchor = (e.target as Element | null)?.closest?.(`.${LAYER} a`);
      if (!anchor) return;
      e.preventDefault();
      const dest = destFromHref(anchor.getAttribute("href"));
      if (dest !== null) this.follow(dest);
    });
  }

  /** Forget the previous document's links. */
  reset(): void {
    this.generation++;
    this.pages.clear();
  }

  private async draw(pv: PageViewLike): Promise<void> {
    const generation = this.generation;
    const textDiv = pv.textLayer?.div;
    // pdf.js appends .endOfContent once the text layer is complete.
    if (!pv.div || !textDiv?.querySelector(":scope > .endOfContent") || pv.div.querySelector(`:scope > .${LAYER}`)) return;
    const found = await this.bibliography();
    if (!found || generation !== this.generation || !textDiv.isConnected) return;
    let links = this.pages.get(pv.id);
    if (!links) {
      links = this.measure(pv, textDiv, found);
      this.pages.set(pv.id, links);
    }
    if (!links.length || pv.div.querySelector(`:scope > .${LAYER}`)) return;
    const layer = pv.div.createDiv({ cls: LAYER });
    for (const link of links) {
      for (const box of link.boxes) {
        const section = layer.createEl("section", { cls: "linkAnnotation" });
        section.setCssProps({ "--pp-l": pct(box.left), "--pp-t": pct(box.top), "--pp-w": pct(box.width), "--pp-h": pct(box.height) });
        section.createEl("a", { href: link.href });
      }
    }
  }

  /** Where the page's citations are, outside the reference list itself. */
  private measure(pv: PageViewLike, textDiv: HTMLDivElement, { bib, region }: TextBibliography): PlacedLink[] {
    const { raw, nodes } = layerText(textDiv);
    const frame = textDiv.getBoundingClientRect();
    if (!frame.width || !frame.height) return [];
    const out: PlacedLink[] = [];
    for (const link of planLinks(raw, bib)) {
      const from = pointAt(nodes, link.start, false);
      const to = pointAt(nodes, link.end, true);
      if (!from || !to) continue;
      const range = textDiv.doc.createRange();
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
      const boxes = linkBoxes(Array.from(range.getClientRects()), frame);
      const first = boxes[0];
      if (!first) continue;
      if (pv.viewport) {
        const vp = pv.viewport;
        const [x = 0, y = 0] = vp.convertToPdfPoint(first.left * vp.width, (first.top + first.height / 2) * vp.height) as number[];
        const [x0 = 0, , x1 = 612] = pv.viewport.viewBox;
        const width = x1 - x0;
        if (isInReferencesRegion({ page: pv.id, y, x }, region, width)) continue; // the list's own labels
      }
      out.push({ href: "#" + encodeURIComponent(JSON.stringify(link.dest)), boxes });
    }
    return out;
  }
}
