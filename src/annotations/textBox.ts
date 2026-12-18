import { Notice, setIcon, setTooltip } from "obsidian";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { toolColor } from "../reader/tools";
import { TEXT_SIZES } from "../settings";
import { newId } from "../store/log";
import { S } from "../strings";
import { barShift } from "./barPlacement";
import { colorLabel } from "./colors";
import { onBarPress } from "./press";
import type { AnnotationController } from "./controller";
import { fractionsFromPdfRect, pdfRectFromFractions, type FractionRect } from "./geometry";
import { placeTextBox } from "./layer";
import type { Annotation, PdfRect } from "./model";
import { keepOnPage, textBoxIsEmpty, textBoxRect, uprightPage } from "./textBoxGeometry";

interface Session {
  /** The box as stored when editing began; null for a new one. */
  original: Annotation | null;
  /** The working copy: color and size. Text and place are read off the page when editing ends. */
  box: Annotation;
  /** Where the box is, in fractions of the page (moved by the grip). */
  pos: FractionRect;
  el: HTMLDivElement;
  input: HTMLDivElement;
}

const SIZE_LABELS = ["S", "M", "L"];
const round = (v: number): number => Math.round(v * 100) / 100;

/** Same text, look and place (within half a point): nothing to save. */
function unchanged(a: Annotation, b: Annotation): boolean {
  const ra = a.rects[0];
  const rb = b.rects[0];
  const near = !!ra && !!rb && ra.every((v, i) => Math.abs(v - (rb[i] ?? 0)) < 0.5);
  return near && a.comment === b.comment && a.color === b.color && a.fontSize === b.fontSize;
}

/**
 * Text written on the page, as in Zotero: typed in place, with a bar of colors, sizes and delete above the box and a
 * grip at its corner to move it. While it's edited the box lives here, not in the store; when editing ends, one change
 * goes in as one undo step. A box left empty is dropped (a new one leaves no trace; an old one is deleted).
 */
export class TextBoxEditor {
  private session: Session | null = null;
  /** The pointerdown that ended the last edit: its click places nothing. */
  private closing: Event | null = null;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
    private readonly ctl: AnnotationController,
  ) {
    // Capture: before the page's own handlers, and also for taps outside the reader.
    view.registerDomEvent(
      activeDocument,
      "pointerdown",
      (e) => {
        const s = this.session;
        if (!s || s.el.contains(e.target as Node | null)) return;
        this.closing = e;
        this.finish();
      },
      { capture: true },
    );
    // Going to the background (on iPad, switching apps, after which iOS may end Obsidian) saves the box.
    view.registerDomEvent(activeDocument, "visibilitychange", () => {
      if (activeDocument.visibilityState === "hidden") this.finish();
    });
    view.registerDomEvent(activeWindow, "pagehide", () => this.finish());
  }

  isEditing(): boolean {
    return this.session !== null;
  }

  /** Whether this pointerdown ended an edit. */
  closedBy(e: Event): boolean {
    return this.closing === e;
  }

  /** The box being edited on a page, for the page's layer to keep while it redraws. */
  editing(page: number): { id: string; el: HTMLElement } | null {
    const s = this.session;
    return s && s.box.page === page ? { id: s.box.id, el: s.el } : null;
  }

  /** A new box with its top-left corner at a PDF point, in the text tool's color and size. */
  place(page: number, x: number, y: number): void {
    const vp = this.ctl.pageView(page)?.viewport;
    if (!vp || !this.ctl.writable) return;
    if (!uprightPage(vp.rotation ?? 0)) {
      new Notice(S.textBoxRotatedPage);
      return;
    }
    const settings = this.plugin.settings;
    const fontSize = TEXT_SIZES[settings.textSize] ?? 14;
    const bounds = pdfRectFromFractions({ x0: 0, y0: 0, x1: 1, y1: 1 }, vp);
    this.open(
      {
        id: newId(),
        ts: 0,
        kind: "text",
        page,
        rects: [textBoxRect(x, y, fontSize, bounds)],
        color: toolColor(settings, "text") ?? "#ff6666",
        comment: "",
        fontSize,
        created: Date.now(),
        author: this.plugin.deviceId,
      },
      null,
    );
  }

  /** Edit a stored box. */
  edit(a: Annotation): void {
    if (this.session?.box.id === a.id) return;
    this.open({ ...a }, a);
  }

  private open(box: Annotation, original: Annotation | null): void {
    this.finish();
    const pv = this.ctl.pageView(box.page);
    const rect = box.rects[0];
    if (!pv?.div || !pv.viewport || !rect) return;
    const el = createDiv({ cls: "pp-annot-text is-editing", attr: { "data-ann-id": box.id } });
    placeTextBox(el, box, pv.viewport);
    const input = el.createDiv({
      cls: "pp-text-input",
      attr: { role: "textbox", "aria-multiline": "true", "aria-label": S.textBox, "data-placeholder": S.textPlaceholder, spellcheck: "false" },
    });
    input.contentEditable = "plaintext-only";
    input.setText(box.comment ?? "");
    const s: Session = { original, box, pos: fractionsFromPdfRect(rect, pv.viewport), el, input };
    this.session = s;
    this.renderBar(s);
    this.makeGrip(s);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        e.stopPropagation();
        this.finish();
      }
    });
    input.addEventListener("focusout", (e) => {
      // Not when the window loses focus, the page is re-rendered (zoom), or focus moves within the box.
      if (!el.isConnected || !activeDocument.hasFocus() || el.contains(e.relatedTarget as Node | null)) return;
      window.setTimeout(() => {
        if (this.session === s && !el.contains(activeDocument.activeElement)) this.finish();
      }, 0);
    });
    // Drawn into the page's layer, which keeps it while the page redraws.
    this.ctl.drawPage(box.page);
    const top = el.getBoundingClientRect().top - this.view.container.getBoundingClientRect().top;
    el.toggleClass("is-below", top < 56);
    this.placeBar(s);
    input.focus();
    // Caret at the end of an old box's text.
    const sel = activeDocument.getSelection();
    if (sel && input.lastChild) {
      sel.removeAllRanges();
      const range = activeDocument.createRange();
      range.selectNodeContents(input);
      range.collapse(false);
      sel.addRange(range);
    }
  }

  private renderBar(s: Session): void {
    s.el.querySelector(":scope > .pp-text-bar")?.remove();
    const bar = s.el.createDiv({ cls: "pp-text-bar" });
    const button = (cls: string, label: string, onClick: () => void): HTMLButtonElement => {
      const b = bar.createEl("button", { cls: `pp-bar-button ${cls}`, attr: { "aria-label": label } });
      setTooltip(b, label);
      // Keeps the text focused (and the iPad keyboard up), and acts on lift: iPad may send no click.
      onBarPress(b, onClick);
      return b;
    };
    const palette = this.plugin.settings.palette;
    for (const c of palette) {
      const b = button("pp-swatch", colorLabel(c.color, palette), () => this.restyle(s, { color: c.color }));
      b.setCssProps({ "--pp-c": c.color });
      b.toggleClass("is-active", c.color === s.box.color.toLowerCase());
    }
    bar.createDiv({ cls: "pp-editor-sep" });
    const names = [S.textSmall, S.textMedium, S.textLarge];
    TEXT_SIZES.forEach((size, i) => {
      const b = button("pp-text-size", names[i] ?? String(size), () => this.restyle(s, { fontSize: size }));
      b.setText(SIZE_LABELS[i] ?? String(size));
      b.toggleClass("is-active", size === s.box.fontSize);
    });
    bar.createDiv({ cls: "pp-editor-sep" });
    setIcon(button("", S.editorDelete, () => this.remove()), "trash-2");
    this.placeBar(s);
  }

  /** Keep the bar inside the view: a box near the right margin would push its sizes and delete off the screen. */
  private placeBar(s: Session): void {
    const bar = s.el.querySelector<HTMLElement>(":scope > .pp-text-bar");
    if (!bar || !s.el.isConnected) return;
    bar.setCssProps({ "--pp-bar-shift": "0px" });
    const b = bar.getBoundingClientRect();
    const view = this.view.container;
    const shift = barShift({ left: b.left, width: b.width }, { left: view.getBoundingClientRect().left, width: view.clientWidth });
    bar.setCssProps({ "--pp-bar-shift": `${shift}px` });
  }

  private restyle(s: Session, patch: Partial<Pick<Annotation, "color" | "fontSize">>): void {
    if (this.session !== s) return;
    s.box = { ...s.box, ...patch };
    s.el.setCssProps({ "--pp-c": s.box.color, "--pp-fs": String(s.box.fontSize ?? 14) });
    this.renderBar(s);
  }

  /** A handle at the top-left corner that moves the box, with any pointer. */
  private makeGrip(s: Session): void {
    const grip = s.el.createDiv({ cls: "pp-text-grip", attr: { "aria-label": S.textMove } });
    setIcon(grip, "grip-vertical");
    let drag: { id: number; x: number; y: number; left: number; top: number } | null = null;
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        grip.setPointerCapture(e.pointerId);
      } catch {
        // Already released; moving still follows the grip.
      }
      drag ={ id: e.pointerId, x: e.clientX, y: e.clientY, left: s.pos.left, top: s.pos.top };
    });
    grip.addEventListener("pointermove", (e) => {
      const layer = s.el.parentElement;
      if (drag?.id !== e.pointerId || !layer) return;
      const box = layer.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      s.pos = keepOnPage(s.pos, drag.left + (e.clientX - drag.x) / box.width, drag.top + (e.clientY - drag.y) / box.height);
      s.el.setCssProps({ "--pp-l": `${(s.pos.left * 100).toFixed(4)}%`, "--pp-t": `${(s.pos.top * 100).toFixed(4)}%` });
    });
    const end = (e: PointerEvent): void => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId);
      this.placeBar(s);
    };
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  }

  /** The box's place on the page now: where it was moved, as tall as its text. */
  private measure(s: Session): PdfRect | null {
    const vp = this.ctl.pageView(s.box.page)?.viewport;
    const layer = s.el.parentElement;
    const height = s.input.offsetHeight;
    if (!vp || !layer || !s.el.isConnected || height <= 0 || layer.offsetHeight <= 0) return null;
    const { left, top, width } = s.pos;
    const r = pdfRectFromFractions({ x0: left, y0: top, x1: left + width, y1: top + height / layer.offsetHeight }, vp);
    return [round(r[0]), round(r[1]), round(r[2]), round(r[3])];
  }

  /** End editing: save the box as one undo step, or drop it if it's empty. */
  finish(): void {
    const s = this.session;
    if (!s) return;
    const text = s.input.innerText.replace(/\n$/, "");
    const rect = this.measure(s) ?? s.box.rects[0];
    this.session = null;
    s.el.remove();
    if (textBoxIsEmpty(text) || !rect) {
      if (s.original) this.ctl.delete(s.original.id);
    } else {
      const after: Annotation = { ...s.box, comment: text, rects: [rect] };
      if (!s.original || !unchanged(s.original, after)) this.ctl.commitTextBox(s.original, after);
    }
    this.ctl.drawPage(s.box.page);
  }

  /** The saved box being edited, if any (a new box has no id in the store yet). */
  editingId(): string | null {
    return this.session?.original?.id ?? null;
  }

  /** The box was deleted elsewhere (the list, undo, another device): stop editing it and save nothing. */
  abandon(): void {
    const s = this.session;
    if (!s) return;
    this.session = null;
    s.el.remove();
    this.ctl.drawPage(s.box.page);
  }

  /** The bar's delete: a new box leaves no trace, an old one is deleted as one undo step. */
  private remove(): void {
    const s = this.session;
    if (!s) return;
    this.session = null;
    s.el.remove();
    if (s.original) this.ctl.delete(s.original.id);
    this.ctl.drawPage(s.box.page);
  }
}
