import type { PaperView } from "../reader/PaperView";
import { S } from "../strings";
import { destFromHref, dropInternalLinkTitles, type Dest } from "./click";
import type { CitationController } from "./controller";

const HOVER_DELAY_MS = 350;
const LONG_PRESS_MS = 500;
const HIDE_GRACE_MS = 300;
const ABSTRACT_CHARS = 300;
const LINK_SELECTOR = ".annotationLayer .linkAnnotation > a[href^='#']";
const TITLED_LINKS = ".annotationLayer .linkAnnotation > a[title]";

/** Preview card for citations: hover on desktop, long-press with finger or pencil on iPad. */
export class CitationPopover {
  private el: HTMLDivElement | null = null;
  private showTimer: number | undefined;
  private hideTimer: number | undefined;
  private pressTimer: number | undefined;
  private pressStart: { x: number; y: number } | null = null;
  private suppressClickUntil = 0;
  /** Bumped on every show/hide so a late resolve can't fill a card that has moved on. */
  private generation = 0;

  constructor(
    private readonly view: PaperView,
    private readonly citations: CitationController,
  ) {
    const container = view.container;
    // No native tooltip over the card: pdf.js titles every internal link with its own text.
    dropInternalLinkTitles(container.querySelectorAll(TITLED_LINKS));
    const onLinks = ({ source }: { source: { div: HTMLElement } }): void => {
      dropInternalLinkTitles(source.div.querySelectorAll(TITLED_LINKS));
    };
    view.eventBus.on("annotationlayerrendered", onLinks);
    view.register(() => view.eventBus.off("annotationlayerrendered", onLinks));
    view.registerDomEvent(container, "mouseover", (e) => this.onMouseOver(e));
    view.registerDomEvent(container, "mouseout", (e) => this.onMouseOut(e));
    view.registerDomEvent(container, "pointerdown", (e) => this.onPointerDown(e));
    view.registerDomEvent(container, "pointermove", (e) => this.onPointerMove(e));
    view.registerDomEvent(container, "pointerup", () => this.cancelPress());
    view.registerDomEvent(container, "pointercancel", () => this.cancelPress());
    // A long-press that opened the card must not also follow the link.
    view.registerDomEvent(
      container,
      "click",
      (e) => {
        if (Date.now() < this.suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      { capture: true },
    );
    view.registerDomEvent(container, "scroll", () => this.hide());
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape") this.hide();
    });
    view.registerDomEvent(activeDocument, "pointerdown", (e) => {
      if (this.el && !this.el.contains(e.target as Node) && !(e.target as Element | null)?.closest?.(LINK_SELECTOR)) this.hide();
    });
  }

  /** Show the card for `dest` next to `anchor`, if `dest` is a citation. */
  show(anchor: HTMLElement, dest: Dest): void {
    const generation = ++this.generation;
    void this.citations.isCitation(dest).then(
      (isCitation) => {
        if (isCitation && generation === this.generation && anchor.isConnected) this.render(anchor, dest, generation);
      },
      () => undefined,
    );
  }

  hide(): void {
    this.generation++;
    window.clearTimeout(this.showTimer);
    window.clearTimeout(this.hideTimer);
    this.el?.remove();
    this.el = null;
  }

  private render(anchor: HTMLElement, dest: Dest, generation: number): void {
    this.el?.remove();
    const card = this.view.contentEl.createDiv({ cls: "pp-popover" });
    this.el = card;
    card.addEventListener("mouseenter", () => window.clearTimeout(this.hideTimer));
    card.addEventListener("mouseleave", () => this.scheduleHide());

    const meta = card.createDiv({ cls: "pp-popover-meta" });
    const entryEl = card.createDiv({ cls: "pp-popover-entry", text: "…" });
    const actions = card.createDiv({ cls: "pp-popover-actions" });
    const open = actions.createEl("button", { text: S.popoverOpen, cls: "mod-cta" });
    open.addEventListener("click", () => {
      this.hide();
      void this.citations.openInBrowser(dest);
    });
    const go = actions.createEl("button", { text: S.popoverGoToReference });
    go.addEventListener("click", () => {
      this.hide();
      this.view.jumpTo(dest);
    });
    this.position(card, anchor);

    void this.citations.entryFor(dest).then((entry) => {
      if (generation !== this.generation) return;
      entryEl.setText(entry ?? S.popoverNoEntry);
      this.position(card, anchor);
    });
    void this.citations.resolve(dest).then((r) => {
      if (generation !== this.generation || !r?.title) return;
      meta.createDiv({ cls: "pp-popover-title", text: r.title });
      const byline = [formatAuthors(r.authors), r.year ? String(r.year) : ""].filter(Boolean).join(" · ");
      if (byline) meta.createDiv({ cls: "pp-popover-byline", text: byline });
      if (r.abstract) meta.createDiv({ cls: "pp-popover-abstract", text: truncate(r.abstract, ABSTRACT_CHARS) });
      this.position(card, anchor);
    });
  }

  /** Below the link, or above it when there is no room; kept inside the view. */
  private position(card: HTMLElement, anchor: HTMLElement): void {
    const host = this.view.contentEl.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    const width = Math.min(420, host.width - 16);
    card.setCssProps({ "--pp-popover-width": `${width}px` });
    const left = Math.max(8, Math.min(a.left - host.left, host.width - width - 8));
    const below = a.bottom - host.top + 6;
    const height = card.offsetHeight;
    const top = below + height > host.height - 8 ? Math.max(8, a.top - host.top - height - 6) : below;
    card.setCssProps({ "--pp-popover-left": `${left}px`, "--pp-popover-top": `${top}px` });
  }

  private linkFrom(e: Event): { anchor: HTMLAnchorElement; dest: Dest } | null {
    const anchor = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(LINK_SELECTOR);
    const dest = anchor ? destFromHref(anchor.getAttribute("href")) : null;
    return anchor && dest !== null ? { anchor, dest } : null;
  }

  private onMouseOver(e: MouseEvent): void {
    const link = this.linkFrom(e);
    if (!link) return;
    window.clearTimeout(this.hideTimer);
    window.clearTimeout(this.showTimer);
    this.showTimer = window.setTimeout(() => this.show(link.anchor, link.dest), HOVER_DELAY_MS);
  }

  private onMouseOut(e: MouseEvent): void {
    if (!this.linkFrom(e)) return;
    window.clearTimeout(this.showTimer);
    if (this.el) this.scheduleHide();
  }

  private scheduleHide(): void {
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.hide(), HIDE_GRACE_MS);
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.pointerType === "mouse") return;
    const link = this.linkFrom(e);
    if (!link) return;
    this.cancelPress();
    this.pressStart = { x: e.clientX, y: e.clientY };
    this.pressTimer = window.setTimeout(() => {
      this.pressStart = null;
      this.suppressClickUntil = Date.now() + 800;
      this.show(link.anchor, link.dest);
    }, LONG_PRESS_MS);
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.pressStart && Math.hypot(e.clientX - this.pressStart.x, e.clientY - this.pressStart.y) > 10) this.cancelPress();
  }

  private cancelPress(): void {
    window.clearTimeout(this.pressTimer);
    this.pressStart = null;
  }
}

function formatAuthors(authors: string[] | undefined): string {
  if (!authors?.length) return "";
  return authors.length > 3 ? `${authors.slice(0, 3).join(", ")} et al.` : authors.join(", ");
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…";
}
