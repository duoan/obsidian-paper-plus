import type { PDFDocumentProxy } from "pdfjs-dist";
import { colorLabel } from "../annotations/colors";
import type { AnnotationTool } from "../settings";
import { S } from "../strings";
import { flattenOutline } from "./outline";
import type { PaperView } from "./PaperView";
import { setToolIcon } from "./icons";
import { pageColorName, showPageColorMenu } from "../theme/pageColorMenu";
import { DRAW_ICONS, drawToolName, showColorMenu, showDrawMenu } from "./toolMenus";
import { isDrawTool, toolColor } from "./tools";

interface FindMatchesCount {
  current: number;
  total: number;
}

/** Reader toolbar: history, page number, zoom, search, sidebar, page color, then Zotero's tools and a color. */
export class Toolbar {
  readonly el: HTMLDivElement;
  readonly darkButton: HTMLButtonElement;
  readonly toolButtons: Record<AnnotationTool, HTMLButtonElement>;
  readonly drawButton: HTMLButtonElement;
  readonly colorButton: HTMLButtonElement;
  private readonly colorDot: HTMLDivElement;

  private readonly backButton: HTMLButtonElement;
  private readonly forwardButton: HTMLButtonElement;
  private readonly pageInput: HTMLInputElement;
  private readonly pageCount: HTMLSpanElement;
  private readonly undoButton: HTMLButtonElement;
  private readonly redoButton: HTMLButtonElement;
  private readonly searchBar: HTMLDivElement;
  private readonly searchInput: HTMLInputElement;
  private readonly searchCount: HTMLSpanElement;
  private readonly outlineEl: HTMLDivElement;
  private outlineLoadedFor: PDFDocumentProxy | null = null;

  constructor(
    private readonly view: PaperView,
    parent: HTMLElement,
    private readonly body: HTMLElement,
    outlineEl: HTMLDivElement,
  ) {
    this.outlineEl = outlineEl;
    this.el = parent.createDiv({ cls: "pp-toolbar" });

    const nav = this.el.createDiv({ cls: "pp-toolbar-group" });
    this.backButton = this.button(nav, "arrow-left", S.toolbarBack, () => view.goBack());
    this.forwardButton = this.button(nav, "arrow-right", S.toolbarForward, () => view.goForward());

    const pages = this.el.createDiv({ cls: "pp-toolbar-group" });
    this.pageInput = pages.createEl("input", { cls: "pp-page-input", type: "text", attr: { "aria-label": S.toolbarPage, inputmode: "numeric" } });
    this.pageCount = pages.createSpan({ cls: "pp-page-count" });
    this.pageInput.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const page = Number.parseInt(this.pageInput.value, 10);
      if (Number.isFinite(page)) {
        view.history.push(view.currentLocation());
        view.goToPage(page);
        this.refresh();
      }
      this.pageInput.blur();
    });

    const zoom = this.el.createDiv({ cls: "pp-toolbar-group" });
    // On touch screens pinching zooms; the step buttons would only crowd the toolbar.
    this.button(zoom, "zoom-out", S.toolbarZoomOut, () => view.pdfViewer.decreaseScale()).addClass("pp-zoom-step");
    this.button(zoom, "zoom-in", S.toolbarZoomIn, () => view.pdfViewer.increaseScale()).addClass("pp-zoom-step");
    this.button(zoom, "move-horizontal", S.toolbarFitWidth, () => {
      view.pdfViewer.currentScaleValue = "page-width";
    });

    const tools = this.el.createDiv({ cls: "pp-toolbar-group" });
    this.button(tools, "search", S.toolbarSearch, () => this.toggleSearch());
    this.button(tools, "panel-left", S.toolbarSidebar, () => this.toggleSidebar());
    this.darkButton = this.button(tools, "contrast", S.toolbarPageColor(pageColorName(view.plugin.settings.pageColor)), () => showPageColorMenu(view, this.darkButton));

    // Zotero's tools, in Zotero's order, then the active tool's color.
    const annotate = this.el.createDiv({ cls: "pp-toolbar-group" });
    const toolButton = (tool: AnnotationTool, icon: string, label: string) => this.button(annotate, icon, label, () => view.tools.toggle(tool));
    this.toolButtons = {
      highlight: toolButton("highlight", "highlighter", S.toolbarHighlightText),
      underline: toolButton("underline", "underline", S.toolbarUnderlineText),
      note: toolButton("note", "sticky-note", S.toolbarNote),
      text: toolButton("text", "type", S.toolbarText),
      area: toolButton("area", "square-dashed", S.toolbarArea),
    };
    this.drawButton = this.button(annotate, DRAW_ICONS[view.plugin.settings.drawTool], "", () =>
      view.tools.set(isDrawTool(view.tools.active) ? null : view.plugin.settings.drawTool),
    );
    this.button(annotate, "chevron-down", S.toolbarDrawMenu, () => showDrawMenu(view, this.drawButton)).addClass("pp-toolbar-chevron");
    this.colorButton = annotate.createEl("button", { cls: "clickable-icon pp-toolbar-button pp-color-button" });
    this.colorDot = this.colorButton.createDiv({ cls: "pp-color-dot" });
    this.colorButton.addEventListener("click", () => showColorMenu(view, this.colorButton));
    view.tools.onChange(() => this.updateTool());

    // On iPad without a keyboard there's no Cmd-Z: undo and redo as buttons (hidden on desktop).
    const edits = this.el.createDiv({ cls: "pp-toolbar-group pp-edit-steps" });
    this.undoButton = this.button(edits, "undo-2", S.toolbarUndo, () => view.edits.undo());
    this.redoButton = this.button(edits, "redo-2", S.toolbarRedo, () => view.edits.redo());
    view.edits.onChange(() => this.refreshEdits());
    this.refreshEdits();

    this.searchBar = parent.createDiv({ cls: "pp-searchbar" });
    this.searchInput = this.searchBar.createEl("input", { type: "search", attr: { "aria-label": S.toolbarSearch, placeholder: S.toolbarSearchPlaceholder } });
    this.button(this.searchBar, "chevron-up", S.toolbarFindPrevious, () => this.find(true, "again"));
    this.button(this.searchBar, "chevron-down", S.toolbarFindNext, () => this.find(false, "again"));
    this.searchCount = this.searchBar.createSpan({ cls: "pp-search-count" });
    this.button(this.searchBar, "x", S.toolbarCloseSearch, () => this.closeSearch());
    this.searchInput.addEventListener("input", () => this.find(false, ""));
    this.searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.find(e.shiftKey, "again");
      else if (e.key === "Escape") this.closeSearch();
    });

    view.eventBus.on("pagechanging", ({ pageNumber }: { pageNumber: number }) => {
      this.pageInput.value = String(pageNumber);
    });
    view.eventBus.on("updatefindmatchescount", ({ matchesCount }: { matchesCount: FindMatchesCount }) => this.showCount(matchesCount));
    view.eventBus.on("updatefindcontrolstate", ({ matchesCount }: { matchesCount?: FindMatchesCount }) => {
      if (matchesCount) this.showCount(matchesCount);
    });
    this.refresh();
    this.updateTool();
  }

  /** Called when a document finishes loading (or is closed, with null). */
  documentChanged(doc: PDFDocumentProxy | null): void {
    this.pageCount.setText(doc ? `/ ${doc.numPages}` : "");
    this.pageInput.value = doc ? String(this.view.pdfViewer.currentPageNumber) : "";
    this.outlineLoadedFor = null;
    this.outlineEl.empty();
    if (this.view.sidebar.isOpen()) void this.loadOutline();
    this.refresh();
  }

  /** Show the page color, or that this paper keeps its original colors. */
  updateDarkButton(): void {
    const original = this.view.isOriginalColors();
    this.darkButton.setAttribute("aria-label", S.toolbarPageColor(original ? S.pageColorOriginal : pageColorName(this.view.plugin.settings.pageColor)));
    this.darkButton.toggleClass("is-active", original);
  }

  /** Show the active tool, the Draw button's tool, and the color the color button would change. */
  updateTool(): void {
    const settings = this.view.plugin.settings;
    const active = this.view.tools.active;
    for (const [tool, button] of Object.entries(this.toolButtons)) button.toggleClass("is-active", tool === active);
    setToolIcon(this.drawButton, DRAW_ICONS[settings.drawTool]);
    this.drawButton.setAttribute("aria-label", S.toolbarDraw(drawToolName(settings.drawTool)));
    this.drawButton.toggleClass("is-active", isDrawTool(active));
    const color = toolColor(settings, active);
    this.colorButton.disabled = color === null;
    this.colorDot.setCssProps({ "--pp-c": color ?? "transparent" });
    this.colorButton.setAttribute("aria-label", color ? S.toolbarColor(colorLabel(color, settings.palette)) : S.toolbarColorNone);
  }

  /** Sync button states with the navigation history. */
  refresh(): void {
    this.backButton.disabled = !this.view.history.canBack;
    this.forwardButton.disabled = !this.view.history.canForward;
  }

  private refreshEdits(): void {
    this.undoButton.disabled = !this.view.edits.canUndo();
    this.redoButton.disabled = !this.view.edits.canRedo();
  }

  private button(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLButtonElement {
    const b = parent.createEl("button", { cls: "clickable-icon pp-toolbar-button", attr: { "aria-label": label } });
    setToolIcon(b, icon);
    b.addEventListener("click", onClick);
    return b;
  }

  /** Open (or refocus) the search bar. */
  openSearch(): void {
    this.searchBar.addClass("is-open");
    this.searchInput.focus();
    this.searchInput.select();
  }

  private toggleSearch(): void {
    const open = !this.searchBar.hasClass("is-open");
    if (!open) return this.closeSearch();
    this.searchBar.addClass("is-open");
    this.searchInput.focus();
    this.searchInput.select();
  }

  private closeSearch(): void {
    this.searchBar.removeClass("is-open");
    this.searchCount.setText("");
    this.view.eventBus.dispatch("findbarclose", { source: this.view });
  }

  private find(findPrevious: boolean, type: "" | "again"): void {
    const query = this.searchInput.value;
    if (!query) {
      this.searchCount.setText("");
      return;
    }
    this.view.eventBus.dispatch("find", {
      source: this.view,
      type,
      query,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious,
      matchDiacritics: false,
    });
  }

  private showCount({ current, total }: FindMatchesCount): void {
    this.searchCount.setText(this.searchInput.value ? `${total ? current : 0} / ${total}` : "");
  }

  private toggleSidebar(): void {
    if (this.view.sidebar.toggle()) void this.loadOutline();
    this.view.onResize();
  }

  private async loadOutline(): Promise<void> {
    const doc = this.view.pdfDocument;
    if (!doc || this.outlineLoadedFor === doc) return;
    this.outlineLoadedFor = doc;
    const rows = flattenOutline(await doc.getOutline());
    if (this.view.pdfDocument !== doc) return;
    this.outlineEl.empty();
    if (rows.length === 0) {
      this.outlineEl.createDiv({ cls: "pp-outline-empty", text: S.outlineEmpty });
      return;
    }
    for (const row of rows) {
      const item = this.outlineEl.createDiv({ cls: "pp-outline-row tree-item-self is-clickable", text: row.title });
      item.setCssProps({ "--pp-depth": String(row.depth) });
      const dest = row.dest;
      if (dest !== null) item.addEventListener("click", () => this.view.jumpTo(dest));
    }
  }
}
