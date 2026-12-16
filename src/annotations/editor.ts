import { Notice, setIcon, setTooltip } from "obsidian";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { S } from "../strings";
import { colorName } from "./colors";
import type { AnnotationController } from "./controller";
import type { Annotation } from "./model";

const SAVE_DELAY_MS = 500;

/** Popover for one annotation: color, highlight/underline, comment, copy link, delete. */
export class AnnotationEditor {
  private el: HTMLDivElement | null = null;
  private current: Annotation | null = null;
  /** The annotation as it was when the editor opened; one undo step covers all comment typing. */
  private original: Annotation | null = null;
  private textarea: HTMLTextAreaElement | null = null;
  private saveTimer: number | undefined;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
    private readonly ctl: AnnotationController,
  ) {
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape" && this.el) this.hide();
    });
    view.registerDomEvent(activeDocument, "pointerdown", (e) => {
      if (this.el && !this.el.contains(e.target as Node) && !(e.target as Element | null)?.closest?.(".pp-annot-note")) this.hide();
    });
  }

  isOpen(): boolean {
    return !!this.el;
  }

  /** Open next to a client-space point. */
  show(a: Annotation, at: { x: number; y: number }, opts: { focus?: boolean } = {}): void {
    this.hide();
    this.current = a;
    this.original = a;
    const card = this.view.contentEl.createDiv({ cls: "pp-annot-editor" });
    this.el = card;
    this.render(card, a);
    this.position(card, at);
    if (opts.focus) this.textarea?.focus();
  }

  /** The annotation the editor shows, if it's open. */
  showing(): string | null {
    return this.el ? (this.current?.id ?? null) : null;
  }

  /** Its annotation was deleted elsewhere (the list, undo, another device): close without saving anything. */
  dismiss(): void {
    window.clearTimeout(this.saveTimer);
    this.el?.remove();
    this.el = null;
    this.current = null;
    this.original = null;
    this.textarea = null;
  }

  /** Save a comment still waiting for its typing pause, keeping the editor open. */
  saveNow(): void {
    this.saveComment();
  }

  hide(): void {
    if (!this.el) return;
    this.saveComment();
    const before = this.original;
    const after = this.current ? this.ctl.get(this.current.id) : null;
    if (before && after && (before.comment ?? "") !== (after.comment ?? "")) this.ctl.recordChange(before, after);
    this.el.remove();
    this.el = null;
    this.current = null;
    this.original = null;
    this.textarea = null;
  }

  private render(card: HTMLDivElement, a: Annotation): void {
    const row = card.createDiv({ cls: "pp-editor-row" });
    const palette = this.plugin.settings.palette;
    for (const c of palette) {
      const b = this.iconButton(row, null, colorName(c.color, palette), () => this.change({ color: c.color }));
      b.addClass("pp-swatch");
      b.toggleClass("is-active", c.color === a.color.toLowerCase());
      b.setCssProps({ "--pp-c": c.color });
    }
    if (a.kind === "highlight" || a.kind === "underline") {
      row.createDiv({ cls: "pp-editor-sep" });
      this.iconButton(row, "highlighter", S.highlight, () => this.change({ kind: "highlight" })).toggleClass("is-active", a.kind === "highlight");
      this.iconButton(row, "underline", S.underline, () => this.change({ kind: "underline" })).toggleClass("is-active", a.kind === "underline");
    }
    row.createDiv({ cls: "pp-editor-spacer" });
    this.iconButton(row, "link", S.editorCopyLink, () => void this.copyLink());
    this.iconButton(row, "trash-2", S.editorDelete, () => {
      const id = this.current?.id;
      this.current = null;
      this.hide();
      if (id) this.ctl.delete(id);
    });

    if (a.quote) card.createDiv({ cls: "pp-editor-quote", text: a.quote });
    this.renderImage(card, a);
    const textarea = card.createEl("textarea", { cls: "pp-editor-comment", attr: { placeholder: S.editorCommentPlaceholder, rows: "3" } });
    textarea.value = a.comment ?? "";
    textarea.addEventListener("input", () => {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = window.setTimeout(() => this.saveComment(), SAVE_DELAY_MS);
    });
    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) this.hide();
    });
    this.textarea = textarea;
  }

  /** An area's image, under the colors (once it's saved). */
  private renderImage(card: HTMLElement, a: Annotation): void {
    const file = this.ctl.areaImage(a);
    if (!file || card.querySelector(".pp-editor-image")) return;
    const img = createEl("img", { cls: "pp-editor-image", attr: { src: this.plugin.app.vault.getResourcePath(file), alt: "" } });
    card.querySelector(".pp-editor-row")?.after(img);
  }

  /** An area's image was just saved: show it if the editor is open on that area. */
  imageSaved(a: Annotation): void {
    if (this.el && this.current?.id === a.id) this.renderImage(this.el, a);
  }

  private iconButton(parent: HTMLElement, icon: string | null, label: string, onClick: () => void): HTMLButtonElement {
    const b = parent.createEl("button", { cls: "pp-bar-button", attr: { "aria-label": label } });
    if (icon) setIcon(b, icon);
    setTooltip(b, label);
    b.addEventListener("click", onClick);
    return b;
  }

  /** Color or kind change: saved at once as its own undo step, editor re-rendered. */
  private change(patch: Partial<Pick<Annotation, "color" | "kind">>): void {
    if (!this.current || !this.el) return;
    this.saveComment();
    const updated = this.ctl.update(this.current.id, patch);
    if (!updated) return;
    this.current = updated;
    this.original = updated;
    const comment = this.textarea?.value;
    this.el.empty();
    this.render(this.el, updated);
    if (this.textarea && comment !== undefined) this.textarea.value = comment;
  }

  private saveComment(): void {
    window.clearTimeout(this.saveTimer);
    if (!this.current || !this.textarea) return;
    const comment = this.textarea.value;
    const stored = this.ctl.get(this.current.id);
    if (!stored || (stored.comment ?? "") === comment) return;
    const patch: Partial<Annotation> = { comment };
    const updated = this.ctl.update(this.current.id, comment ? patch : { comment: undefined }, false);
    if (updated) this.current = updated;
  }

  private async copyLink(): Promise<void> {
    if (!this.current) return;
    await navigator.clipboard.writeText(this.ctl.linkTo(this.current));
    new Notice(S.linkCopied);
  }

  private position(card: HTMLElement, at: { x: number; y: number }): void {
    const host = this.view.contentEl.getBoundingClientRect();
    const width = Math.min(360, host.width - 16);
    card.setCssProps({ "--pp-editor-width": `${width}px` });
    const left = Math.max(8, Math.min(at.x - host.left - width / 2, host.width - width - 8));
    const below = at.y - host.top + 12;
    const height = card.offsetHeight;
    const top = below + height > host.height - 8 ? Math.max(8, at.y - host.top - height - 12) : below;
    card.setCssProps({ "--pp-editor-left": `${left}px`, "--pp-editor-top": `${top}px` });
  }
}
