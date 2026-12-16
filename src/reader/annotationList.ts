import { Notice, setIcon, setTooltip } from "obsidian";
import { imagePath } from "../annotations/areaImage";
import { colorLabel } from "../annotations/colors";
import { filterAnnotations } from "../annotations/filter";
import type { Annotation, AnnotationKind } from "../annotations/model";
import { annotationToMarkdown } from "../annotations/single";
import { S } from "../strings";
import type { PaperView } from "./PaperView";
import { showPopover, type PopoverItem } from "./popover";
import type { Sidebar } from "./sidebar";

const KIND_ICONS: Record<AnnotationKind, string> = { highlight: "highlighter", underline: "underline", note: "sticky-note", text: "type", image: "square-dashed" };
const KIND_ORDER: AnnotationKind[] = ["highlight", "underline", "note", "text", "image"];

function kindName(kind: AnnotationKind): string {
  return { highlight: S.kindHighlight, underline: S.kindUnderline, note: S.kindNote, text: S.kindText, image: S.kindImage }[kind];
}

async function copy(text: string, done: string): Promise<void> {
  await navigator.clipboard.writeText(text);
  new Notice(done);
}

/**
 * Every annotation of the paper as cards, in reading order, with a search box and color and kind filters. A card
 * jumps to its annotation; its "…" (or a right-click) changes, copies or deletes it; dragging it into a note drops
 * it there as markdown with a link back.
 */
export class AnnotationList {
  private query = "";
  private readonly colors = new Set<string>();
  private readonly kinds = new Set<AnnotationKind>();
  private timer: number | undefined;
  private dirty = true;
  private readonly filtersEl: HTMLDivElement;
  private readonly listEl: HTMLDivElement;

  constructor(
    private readonly view: PaperView,
    private readonly sidebar: Sidebar,
  ) {
    const el = sidebar.annotationsEl;
    const head = el.createDiv({ cls: "pp-ann-head" });
    const search = head.createEl("input", { cls: "pp-ann-search", type: "search", attr: { placeholder: S.annotationsSearch, "aria-label": S.annotationsSearch } });
    search.addEventListener("input", () => {
      this.query = search.value;
      this.renderList();
    });
    this.filtersEl = head.createDiv({ cls: "pp-ann-filters" });
    this.listEl = el.createDiv({ cls: "pp-ann-list" });
    view.register(sidebar.onShow(() => this.refresh()));
    view.register(() => window.clearTimeout(this.timer));
  }

  /** The annotations changed: redraw soon, if the list is showing (else when it next shows). */
  changed(): void {
    this.dirty = true;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.refresh(), 100);
  }

  private refresh(): void {
    if (!this.dirty || !this.sidebar.isOpen() || this.sidebar.tab !== "annotations") return;
    this.dirty = false;
    this.renderFilters();
    this.renderList();
  }

  private live(): Annotation[] {
    return (this.view.annotations?.all() ?? []).filter((a) => !a.deleted);
  }

  private renderFilters(): void {
    const el = this.filtersEl;
    el.empty();
    const all = this.live();
    const palette = this.view.plugin.settings.palette;
    const used = new Set([...all.map((a) => a.color.toLowerCase()), ...this.colors]);
    // Palette order first, then any other colors (from older palettes or other devices).
    const colors = [...palette.map((c) => c.color).filter((c) => used.has(c)), ...[...used].filter((c) => !palette.some((p) => p.color === c))];
    for (const color of colors) {
      const dot = el.createDiv({ cls: "pp-ann-filter-color", attr: { role: "checkbox", tabindex: "0", "aria-label": colorLabel(color, palette) } });
      dot.setCssProps({ "--pp-c": color });
      this.toggle(dot, this.colors, color);
    }
    const kinds = KIND_ORDER.filter((k) => all.some((a) => a.kind === k) || this.kinds.has(k));
    if (colors.length && kinds.length) el.createDiv({ cls: "pp-ann-filter-sep" });
    for (const kind of kinds) {
      const b = el.createDiv({ cls: "pp-ann-filter-kind", attr: { role: "checkbox", tabindex: "0", "aria-label": kindName(kind) } });
      setIcon(b, KIND_ICONS[kind]);
      this.toggle(b, this.kinds, kind);
    }
  }

  /** A filter chip: on or off, by click or Enter. */
  private toggle<T>(el: HTMLElement, set: Set<T>, value: T): void {
    setTooltip(el, el.getAttr("aria-label") ?? "");
    const sync = (): void => {
      el.toggleClass("is-active", set.has(value));
      el.setAttr("aria-checked", String(set.has(value)));
    };
    const flip = (): void => {
      if (set.has(value)) set.delete(value);
      else set.add(value);
      sync();
      this.renderList();
    };
    sync();
    el.addEventListener("click", flip);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        flip();
      }
    });
  }

  private renderList(): void {
    const el = this.listEl;
    el.empty();
    const all = this.live();
    const shown = filterAnnotations(all, { query: this.query, colors: this.colors, kinds: this.kinds });
    if (!all.length) el.createDiv({ cls: "pp-ann-empty", text: S.annotationsEmpty });
    else if (!shown.length) el.createDiv({ cls: "pp-ann-empty", text: S.annotationsNoMatch });
    for (const a of shown) this.card(a);
  }

  private card(a: Annotation): void {
    const ctl = this.view.annotations;
    if (!ctl) return;
    const card = this.listEl.createDiv({ cls: `pp-ann-card pp-ann-${a.kind}`, attr: { draggable: "true", tabindex: "0", "data-ann-id": a.id } });
    card.setCssProps({ "--pp-c": a.color });
    const head = card.createDiv({ cls: "pp-ann-card-head" });
    setIcon(head.createDiv({ cls: "pp-ann-kind", attr: { "aria-label": kindName(a.kind) } }), KIND_ICONS[a.kind]);
    head.createSpan({ cls: "pp-ann-page", text: `p.${a.page}` });
    head.createDiv({ cls: "pp-ann-spacer" });
    const more = head.createDiv({ cls: "clickable-icon pp-ann-more", attr: { role: "button", "aria-label": S.annotationMore } });
    setIcon(more, "more-horizontal");
    more.addEventListener("click", (e) => {
      e.stopPropagation();
      this.menu(a, more);
    });

    if (a.kind === "highlight" || a.kind === "underline") card.createDiv({ cls: "pp-ann-quote", text: a.quote ?? "" });
    if (a.kind === "text") card.createDiv({ cls: "pp-ann-text", text: a.comment ?? "" });
    if (a.kind === "image") {
      const file = ctl.areaImage(a);
      if (file) card.createEl("img", { cls: "pp-ann-image", attr: { src: this.view.app.vault.getResourcePath(file), alt: "", draggable: "false" } });
    }
    if (a.kind !== "text" && a.comment?.trim()) card.createDiv({ cls: "pp-ann-comment", text: a.comment });

    card.addEventListener("click", () => ctl.focus(a.id));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter") ctl.focus(a.id);
    });
    card.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      this.menu(a, card);
    });
    card.addEventListener("dragstart", (e) => {
      if (!e.dataTransfer) return;
      e.dataTransfer.setData("text/plain", this.markdown(a));
      e.dataTransfer.effectAllowed = "copy";
    });
  }

  /** The annotation as markdown, with a link back to it (and its image, for an area). */
  private markdown(a: Annotation): string {
    const ctl = this.view.annotations;
    const key = ctl?.paperKey;
    return annotationToMarkdown(a, { link: ctl?.linkTo(a) ?? "", image: key ? imagePath(this.view.plugin.settings.dataFolder, key, a.id) : undefined });
  }

  private menu(a: Annotation, anchor: HTMLElement): void {
    const ctl = this.view.annotations;
    if (!ctl) return;
    const palette = this.view.plugin.settings.palette;
    const colors: PopoverItem[] = palette.map((c) => ({
      label: colorLabel(c.color, palette),
      swatch: c.color,
      checked: c.color === a.color.toLowerCase(),
      onClick: () => void ctl.update(a.id, { color: c.color }),
    }));
    const sections = [colors];
    if (a.kind === "highlight" || a.kind === "underline") {
      sections.push([
        { label: S.highlight, icon: "highlighter", checked: a.kind === "highlight", onClick: () => void ctl.update(a.id, { kind: "highlight" }) },
        { label: S.underline, icon: "underline", checked: a.kind === "underline", onClick: () => void ctl.update(a.id, { kind: "underline" }) },
      ]);
    }
    sections.push([
      { label: a.kind === "text" ? S.editText : S.editComment, icon: "pencil", onClick: () => this.edit(a.id) },
      { label: S.editorCopyLink, icon: "link", onClick: () => void copy(ctl.linkTo(a), S.linkCopied) },
      { label: S.copyMarkdown, icon: "clipboard-copy", onClick: () => void copy(this.markdown(a), S.markdownCopied) },
      { label: S.editorDelete, icon: "trash-2", onClick: () => ctl.delete(a.id) },
    ]);
    showPopover(this.view.contentEl, anchor, sections);
  }

  /** Jump to an annotation and open its editor once its page is drawn. */
  private edit(id: string): void {
    const ctl = this.view.annotations;
    if (!ctl) return;
    ctl.focus(id);
    let tries = 0;
    const open = (): void => {
      const a = ctl.get(id);
      if (!a) return;
      if (this.view.container.querySelector(`[data-ann-id="${id}"]`)) ctl.showEditorFor(a, { focus: true });
      else if (++tries < 20) window.setTimeout(open, 100);
    };
    window.setTimeout(open, 50);
  }
}
