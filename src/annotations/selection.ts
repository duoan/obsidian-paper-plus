import { setIcon, setTooltip } from "obsidian";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { S } from "../strings";
import { colorName } from "./colors";
import { mergeLineRects, pdfRectFromFractions, type Viewport } from "./geometry";
import type { PdfRect } from "./model";

export interface PageSelection {
  page: number;
  quote: string;
  rects: PdfRect[];
}

/** The current text selection inside this view's text layers, or null. */
export function currentRange(view: PaperView): Range | null {
  const sel = activeDocument.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!view.container.contains(range.commonAncestorContainer)) return null;
  const layers = Array.from(view.container.querySelectorAll(".textLayer"));
  return layers.some((layer) => range.intersectsNode(layer)) ? range : null;
}

/** Selected text with pdf.js's line breaks (<br>) turned into spaces, whitespace collapsed. */
export function rangeText(range: Range): string {
  const fragment = range.cloneContents();
  fragment.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
  return (fragment.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** Split a selection by page: quote text and line rects in PDF space for each page it touches. */
export function selectionByPage(view: PaperView, range: Range): PageSelection[] {
  const out: PageSelection[] = [];
  const numPages = view.pdfDocument?.numPages ?? 0;
  for (let page = 1; page <= numPages; page++) {
    const pageView = view.pdfViewer.getPageView(page - 1) as { div?: HTMLElement; viewport?: Viewport } | undefined;
    const textLayer = pageView?.div?.querySelector<HTMLElement>(":scope > .textLayer");
    if (!pageView?.viewport || !textLayer || !range.intersectsNode(textLayer)) continue;
    const sub = range.cloneRange();
    if (!textLayer.contains(range.startContainer)) sub.setStart(textLayer, 0);
    if (!textLayer.contains(range.endContainer)) sub.setEnd(textLayer, textLayer.childNodes.length);
    const quote = rangeText(sub);
    if (!quote) continue;
    const box = textLayer.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) continue;
    const lines = mergeLineRects(
      Array.from(sub.getClientRects())
        .filter((r) => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom)
        .map((r) => ({ left: r.left - box.left, top: r.top - box.top, width: r.width, height: r.height })),
    );
    const viewport = pageView.viewport;
    const round = (v: number): number => Math.round(v * 100) / 100;
    const rects = lines.map((l) =>
      pdfRectFromFractions({ x0: l.left / box.width, y0: l.top / box.height, x1: (l.left + l.width) / box.width, y1: (l.top + l.height) / box.height }, viewport).map(round) as PdfRect,
    );
    if (rects.length) out.push({ page, quote, rects });
  }
  return out;
}

export interface SelectionActions {
  highlight(color: string): void;
  underline(color: string): void;
  comment(color: string): void;
}

/** Floating bar over a text selection: palette swatches, underline, and highlight-with-comment. */
export class SelectionBar {
  private el: HTMLDivElement | null = null;
  /** The mouse button is down on the reader: a drag selection still in progress. */
  private pointerDown = false;
  private settle = 0;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
    private readonly actions: SelectionActions,
  ) {
    // Mouse only: on iOS a long-press selection may report its selectionchange before the touch ends,
    // and the bar must still appear for a word selected that way.
    view.registerDomEvent(view.container, "pointerdown", (e) => (this.pointerDown = e.pointerType === "mouse"), { capture: true });
    view.registerDomEvent(activeDocument, "pointerup", () => (this.pointerDown = false), { capture: true });
    view.registerDomEvent(activeDocument, "pointercancel", () => (this.pointerDown = false), { capture: true });
    view.registerDomEvent(view.container, "pointerup", () => window.setTimeout(() => this.update(), 0));
    view.registerDomEvent(view.container, "keyup", (e) => {
      if (e.shiftKey) this.update();
    });
    view.registerDomEvent(view.container, "scroll", () => this.hide());
    view.registerDomEvent(activeDocument, "selectionchange", () => {
      if (this.el && !currentRange(this.view)) this.hide();
      // iOS selection handles move the selection without sending pointer events to the page, so the
      // toolbar follows the selection once it settles. A mouse drag is left to pointerup.
      window.clearTimeout(this.settle);
      if (!this.pointerDown) this.settle = window.setTimeout(() => this.update(), 250);
    });
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape") this.hide();
    });
  }

  update(): void {
    const range = currentRange(this.view);
    const rects = range ? Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0) : [];
    const last = rects.at(-1);
    if (!range || !last) return this.hide();
    this.show(last);
  }

  hide(): void {
    this.el?.remove();
    this.el = null;
  }

  private show(anchor: DOMRect): void {
    this.hide();
    const bar = this.view.contentEl.createDiv({ cls: "pp-selection-bar" });
    this.el = bar;
    const palette = this.plugin.settings.palette;
    const button = (cls: string, label: string, onClick: () => void): HTMLButtonElement => {
      const b = bar.createEl("button", { cls: `pp-bar-button ${cls}` });
      setTooltip(b, label);
      b.setAttr("aria-label", label);
      // Keep the selection alive while clicking.
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.addEventListener("click", () => {
        this.hide();
        onClick();
      });
      return b;
    };
    for (const c of palette) {
      const swatch = button("pp-swatch", `${S.highlight}: ${colorName(c.color, palette)}`, () => this.actions.highlight(c.color));
      swatch.setCssProps({ "--pp-c": c.color });
    }
    const first = palette[0]?.color ?? "#ffd400";
    setIcon(button("", S.underline, () => this.actions.underline(first)), "underline");
    setIcon(button("", S.highlightAndComment, () => this.actions.comment(first)), "message-square-plus");

    const host = this.view.contentEl.getBoundingClientRect();
    const width = bar.offsetWidth;
    const left = Math.max(8, Math.min(anchor.right - host.left - width / 2, host.width - width - 8));
    const below = anchor.bottom - host.top + 8;
    const top = below + bar.offsetHeight > host.height - 8 ? anchor.top - host.top - bar.offsetHeight - 8 : below;
    bar.setCssProps({ "--pp-bar-left": `${left}px`, "--pp-bar-top": `${Math.max(8, top)}px` });
  }
}
