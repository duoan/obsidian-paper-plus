import type { PDFPageProxy, RenderTask } from "pdfjs-dist";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { destFromHref, type Dest } from "./click";
import { isHoverPointer, LongPress, pressPreviews } from "./longPress";
import { placePreview, previewArrow, previewScroll } from "./previewLayout";
import { TEXT_LINK_SELECTOR } from "./textLinks";

const HOVER_DELAY_MS = 350;
/** Time to move the pointer from the link onto the preview (to scroll it) before it closes. */
const HIDE_GRACE_MS = 300;
/** Upper bound on a preview canvas, in device pixels, so a big page at high zoom stays cheap. */
const MAX_CANVAS_PIXELS = 16_777_216;
/** Rendered pages kept, so hovering the same few links again shows them at once. */
const CACHE_SIZE = 2;
/** pdf.js page scale 1 is 72 dpi; the reader's scale is in CSS pixels (96 dpi). */
const PDF_TO_CSS_UNITS = 96 / 72;
/** pdf.js's links, and ours over citations in PDFs without links. */
const LINK_SELECTOR = `.annotationLayer .linkAnnotation > a[href^='#'], ${TEXT_LINK_SELECTOR}`;
/** On the link while its preview is open. */
const SHADED = "pp-link-previewing";

export interface LinkTarget {
  page: number;
  /** The destination point in PDF user space; null when the link only names the page (or one axis). */
  left: number | null;
  top: number | null;
}

type Viewport = ReturnType<PDFPageProxy["getViewport"]>;

/**
 * Zotero-style link preview: resting the mouse on a link inside the paper (a citation, "Table 3", a section), or a
 * long press on it with a finger, shows the page where it goes, at the reader's zoom and colours, in a small window
 * that scrolls. While it's open the link is shaded and an arrow on the window points at it. Nothing in it to click;
 * clicking or tapping the link still does what it always does (the click that ends a long press is dropped).
 */
export class LinkPreview {
  private el: HTMLDivElement | null = null;
  private arrow: HTMLDivElement | null = null;
  private shaded: HTMLElement | null = null;
  private shownHref: string | null = null;
  private showTimer: number | undefined;
  private hideTimer: number | undefined;
  /** Bumped on every show and hide, so a slow render can't show a preview the pointer has left. */
  private generation = 0;
  private task: RenderTask | null = null;
  private readonly cache = new Map<string, HTMLCanvasElement>();
  private readonly press = new LongPress<{ anchor: HTMLAnchorElement; href: string; dest: Dest }>((link) => void this.show(link.anchor, link.href, link.dest));

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
    private readonly locate: (dest: Dest) => Promise<LinkTarget | null>,
  ) {
    const container = view.container;
    view.registerDomEvent(container, "pointerover", (e) => this.onOver(e));
    view.registerDomEvent(container, "pointerout", (e) => this.onOut(e));
    view.registerDomEvent(container, "pointerdown", (e) => this.onDown(e));
    view.registerDomEvent(container, "pointermove", (e) => this.press.move(e.pointerId, e.clientX, e.clientY));
    view.registerDomEvent(container, "pointerup", (e) => this.press.up(e.pointerId));
    view.registerDomEvent(container, "pointercancel", () => this.press.cancel());
    // Capture phase, before pdf.js's onclick and the found citations' handler: the long press's own click doesn't follow the link.
    view.registerDomEvent(
      container,
      "click",
      (e) => {
        if (!this.press.swallowsClick()) return;
        e.preventDefault();
        e.stopPropagation();
      },
      { capture: true },
    );
    view.registerDomEvent(container, "scroll", () => this.hide());
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape") this.hide();
    });
    // Any press outside the preview closes it, including the click that follows the link.
    view.registerDomEvent(
      activeDocument,
      "pointerdown",
      (e) => {
        if (!this.el?.contains(e.target as Node | null)) this.hide();
      },
      { capture: true },
    );
    view.registerEvent(view.app.workspace.on("css-change", () => this.reset()));
    const onZoom = (): void => this.hide();
    view.eventBus.on("scalechanging", onZoom);
    view.eventBus.on("rotationchanging", onZoom);
    view.register(() => {
      view.eventBus.off("scalechanging", onZoom);
      view.eventBus.off("rotationchanging", onZoom);
      this.reset();
    });
  }

  /** Close the preview and forget rendered pages (another document, another theme). */
  reset(): void {
    this.hide();
    this.cache.clear();
  }

  hide(): void {
    this.press.cancel();
    this.generation++;
    window.clearTimeout(this.showTimer);
    window.clearTimeout(this.hideTimer);
    this.task?.cancel();
    this.task = null;
    this.clearShown();
  }

  private clearShown(): void {
    this.el?.remove();
    this.arrow?.remove();
    this.shaded?.removeClass(SHADED);
    this.el = null;
    this.arrow = null;
    this.shaded = null;
    this.shownHref = null;
  }

  private onOver(e: PointerEvent): void {
    // No hover preview while dragging (selecting text, drawing); touch and pencil use a long press.
    if (!isHoverPointer(e.pointerType) || e.buttons !== 0 || !this.plugin.settings.linkPreview) return;
    const link = linkFrom(e.target);
    if (!link) return;
    window.clearTimeout(this.hideTimer);
    // A citation split over two lines is two links to the same place: moving between them keeps the preview.
    if (this.el && this.shownHref === link.href) return;
    window.clearTimeout(this.showTimer);
    this.showTimer = window.setTimeout(() => void this.show(link.anchor, link.href, link.dest), HOVER_DELAY_MS);
  }

  private onOut(e: PointerEvent): void {
    // A finger or pen "leaves" the link when it lifts, which mustn't close what its long press opened.
    if (!isHoverPointer(e.pointerType) || !linkFrom(e.target)) return;
    window.clearTimeout(this.showTimer);
    if (this.el) this.scheduleHide();
  }

  private onDown(e: PointerEvent): void {
    const link = this.plugin.settings.linkPreview && pressPreviews(e.pointerType, this.view.inkTools?.tool != null) ? linkFrom(e.target) : null;
    if (link) this.press.down(e.pointerId, e.clientX, e.clientY, link);
    else this.press.cancel();
  }

  private scheduleHide(): void {
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hide(), HIDE_GRACE_MS);
  }

  /** Render the destination page, then swap it in for any preview already shown (so nothing flashes). */
  private async show(anchor: HTMLElement, href: string, dest: Dest): Promise<void> {
    const generation = ++this.generation;
    this.task?.cancel();
    this.task = null;
    const doc = this.view.pdfDocument;
    if (!doc) return;
    try {
      const target = await this.locate(dest);
      if (!target || generation !== this.generation) return;
      const page = await doc.getPage(target.page);
      if (generation !== this.generation) return;
      const viewport = this.viewportOf(page);
      const canvas = await this.render(page, viewport);
      if (generation !== this.generation || !anchor.isConnected) return;
      this.place(anchor, href, viewport, target, canvas);
    } catch (e) {
      // A newer hover or a hide cancels the render on purpose.
      if (generation === this.generation) console.warn("Paper+: link preview failed", e);
    }
  }

  /** The page's viewport in the reader: same zoom and rotation, in CSS pixels. */
  private viewportOf(page: PDFPageProxy): Viewport {
    const shown = this.view.pdfViewer.getPageView(page.pageNumber - 1) as { viewport?: Viewport } | undefined;
    return (
      shown?.viewport ??
      page.getViewport({ scale: this.view.pdfViewer.currentScale * PDF_TO_CSS_UNITS, rotation: this.view.pdfViewer.pagesRotation })
    );
  }

  private async render(page: PDFPageProxy, viewport: Viewport): Promise<HTMLCanvasElement> {
    const dark = this.view.dark.isActive();
    const key = `${page.pageNumber}|${viewport.scale}|${viewport.rotation}|${this.view.dark.key()}`;
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }
    const canvas = createEl("canvas", { cls: "pp-link-preview-page" });
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)));
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.setCssProps({ "--pp-preview-page-width": `${viewport.width}px`, "--pp-preview-page-height": `${viewport.height}px` });
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D canvas");
    const task = page.render({
      canvasContext: ctx,
      canvas,
      viewport,
      transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      recordImages: true,
    });
    this.task = task;
    try {
      await task.promise;
    } finally {
      if (this.task === task) this.task = null;
    }
    // Same recolouring as the reader's pages; pdf.js keeps the page's image positions once recorded.
    if (dark) this.view.dark.recolor(canvas, (page as { imageCoordinates?: ArrayLike<number> | null }).imageCoordinates);
    this.cache.set(key, canvas);
    for (const old of this.cache.keys()) {
      if (this.cache.size <= CACHE_SIZE) break;
      this.cache.delete(old);
    }
    return canvas;
  }

  private place(anchor: HTMLElement, href: string, viewport: Viewport, target: LinkTarget, canvas: HTMLCanvasElement): void {
    // Placed within the pages' scrolling area (not over the toolbar), positioned in the view's content element.
    const host = this.view.contentEl.getBoundingClientRect();
    const reader = this.view.container.getBoundingClientRect();
    const dx = reader.left - host.left;
    const dy = reader.top - host.top;
    const a = anchor.getBoundingClientRect();
    const page = { width: viewport.width, height: viewport.height };
    const link = { left: a.left - reader.left, top: a.top - reader.top, width: a.width, height: a.height };
    const pos = placePreview(link, reader, page);
    const arrowAt = previewArrow(link, pos, pos.side);
    const [x, y] = viewport.convertToViewportPoint(target.left ?? 0, target.top ?? 0) as [number, number];
    const scroll = previewScroll({ x: target.left === null ? null : x, y: target.top === null ? null : y }, page, pos);

    const box = createDiv({ cls: "pp-link-preview" });
    box.setCssProps({
      "--pp-preview-left": `${pos.left + dx}px`,
      "--pp-preview-top": `${pos.top + dy}px`,
      "--pp-preview-width": `${pos.width}px`,
      "--pp-preview-height": `${pos.height}px`,
    });
    box.appendChild(canvas);
    box.addEventListener("pointerenter", (e) => {
      if (isHoverPointer(e.pointerType)) window.clearTimeout(this.hideTimer);
    });
    box.addEventListener("pointerleave", (e) => {
      if (isHoverPointer(e.pointerType)) this.scheduleHide();
    });
    this.clearShown();
    this.view.contentEl.appendChild(box);
    box.scrollTop = scroll.top;
    box.scrollLeft = scroll.left;
    if (arrowAt) {
      this.arrow = this.view.contentEl.createDiv({ cls: "pp-link-preview-arrow", attr: { "data-side": pos.side } });
      this.arrow.setCssProps({ "--pp-arrow-left": `${arrowAt.left + dx}px`, "--pp-arrow-top": `${arrowAt.top + dy}px` });
    }
    this.shaded = anchor.parentElement;
    this.shaded?.addClass(SHADED);
    this.el = box;
    this.shownHref = href;
  }
}

function linkFrom(target: EventTarget | null): { anchor: HTMLAnchorElement; href: string; dest: Dest } | null {
  const anchor = (target as Element | null)?.closest?.<HTMLAnchorElement>(LINK_SELECTOR);
  const href = anchor?.getAttribute("href");
  const dest = destFromHref(href);
  return anchor && href && dest !== null ? { anchor, href, dest } : null;
}
