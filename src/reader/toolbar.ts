import type { PDFDocumentProxy } from "pdfjs-dist";
import { summaryButtonState } from "../ai/summaryRuns";
import type { ActiveTool } from "../ink/input";
import type { InkTool } from "../ink/model";
import { S } from "../strings";
import { flattenOutline } from "./outline";
import type { PaperView } from "./PaperView";
import { setToolIcon } from "./icons";

interface FindMatchesCount {
  current: number;
  total: number;
}

/** Reader toolbar: history, page number, zoom, search, outline, dark pages, ink, AI summary. */
export class Toolbar {
  readonly el: HTMLDivElement;
  readonly darkButton: HTMLButtonElement;
  readonly noteButton: HTMLButtonElement;
  readonly inkButtons: Record<ActiveTool, HTMLButtonElement>;
  readonly summaryButton: HTMLButtonElement;
  private readonly inkBar: HTMLDivElement;

  private readonly backButton: HTMLButtonElement;
  private readonly forwardButton: HTMLButtonElement;
  private readonly pageInput: HTMLInputElement;
  private readonly pageCount: HTMLSpanElement;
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
    this.button(zoom, "zoom-out", S.toolbarZoomOut, () => view.pdfViewer.decreaseScale());
    this.button(zoom, "zoom-in", S.toolbarZoomIn, () => view.pdfViewer.increaseScale());
    this.button(zoom, "move-horizontal", S.toolbarFitWidth, () => {
      view.pdfViewer.currentScaleValue = "page-width";
    });

    const tools = this.el.createDiv({ cls: "pp-toolbar-group" });
    this.button(tools, "search", S.toolbarSearch, () => this.toggleSearch());
    this.button(tools, "list", S.toolbarOutline, () => this.toggleOutline());
    this.darkButton = this.button(tools, "contrast", S.pageColorsTheme, () => void view.toggleOriginalColors());
    this.noteButton = this.button(tools, "sticky-note", S.toolbarNote, () => view.annotations?.setNoteTool(!view.annotations.noteTool));

    const ink = this.el.createDiv({ cls: "pp-toolbar-group" });
    const inkButton = (tool: ActiveTool, icon: string, label: string) => this.button(ink, icon, label, () => view.inkTools?.toggle(tool));
    this.inkButtons = {
      pen: inkButton("pen", "pen-line", S.toolbarPen),
      highlighter: inkButton("highlighter", "highlighter", S.toolbarHighlighter),
      eraser: inkButton("eraser", "eraser", S.toolbarEraser),
      laser: inkButton("laser", "pp-laser-pointer", S.toolbarLaser),
    };

    // Exactly what the Generate summary command does for this view's PDF, whichever tab is active.
    const ai = this.el.createDiv({ cls: "pp-toolbar-group" });
    this.summaryButton = this.button(ai, "brain", S.toolbarSummary, () => {
      const target = view.plugin.viewNoteTarget(view);
      if (target) void view.plugin.summarize(target);
    });
    this.inkBar = parent.createDiv({ cls: "pp-inkbar" });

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
    this.updateSummaryButton();
  }

  /** Called when a document finishes loading (or is closed, with null). */
  documentChanged(doc: PDFDocumentProxy | null): void {
    this.pageCount.setText(doc ? `/ ${doc.numPages}` : "");
    this.pageInput.value = doc ? String(this.view.pdfViewer.currentPageNumber) : "";
    this.outlineLoadedFor = null;
    this.outlineEl.empty();
    if (this.body.hasClass("has-outline")) void this.loadOutline();
    this.refresh();
    this.updateSummaryButton();
  }

  /** Show whether this paper uses theme colours or its original colours. */
  updateDarkButton(): void {
    const original = this.view.isOriginalColors();
    this.darkButton.setAttribute("aria-label", original ? S.pageColorsOriginal : S.pageColorsTheme);
    this.darkButton.toggleClass("is-active", original);
  }

  /** Off until this PDF's paper is known (as the Generate summary command is); busy while its summary is running. */
  updateSummaryButton(): void {
    const state = summaryButtonState(this.view.annotations?.paperKey, this.view.plugin.summaryRuns);
    this.summaryButton.disabled = state !== "ready";
    this.summaryButton.toggleClass("pp-summarizing", state === "busy");
    this.summaryButton.setAttribute("aria-label", state === "busy" ? S.toolbarSummaryBusy : S.toolbarSummary);
  }

  updateNoteTool(active: boolean): void {
    this.noteButton.toggleClass("is-active", active);
  }

  /** Highlight the active ink tool; show colors and widths for the pen and highlighter. */
  updateInkTool(tool: ActiveTool | null): void {
    for (const [name, button] of Object.entries(this.inkButtons)) button.toggleClass("is-active", name === tool);
    this.renderInkBar(tool === "pen" || tool === "highlighter" ? tool : null);
  }

  private renderInkBar(tool: InkTool | null): void {
    this.inkBar.empty();
    this.inkBar.toggleClass("is-open", tool !== null);
    if (!tool) return;
    const plugin = this.view.plugin;
    const choice = plugin.settings.ink[tool];
    const choose = (patch: Partial<typeof choice>) => {
      plugin.settings.ink[tool] = { ...choice, ...patch };
      void plugin.saveSettings();
      this.renderInkBar(tool);
    };
    plugin.settings.palette.forEach((c, i) => {
      const swatch = this.inkBar.createEl("button", { cls: "pp-bar-button pp-swatch", attr: { "aria-label": c.name || c.color } });
      swatch.setCssProps({ "--pp-c": c.color });
      swatch.toggleClass("is-active", i === choice.color);
      swatch.addEventListener("click", () => choose({ color: i }));
    });
    this.inkBar.createDiv({ cls: "pp-editor-sep" });
    [S.inkThin, S.inkMedium, S.inkThick].forEach((label, i) => {
      const b = this.inkBar.createEl("button", { cls: "pp-bar-button pp-ink-width", attr: { "aria-label": label } });
      b.createDiv({ cls: "pp-ink-width-dot" }).setCssProps({ "--pp-dot": `${4 + i * 4}px` });
      b.toggleClass("is-active", i === choice.width);
      b.addEventListener("click", () => choose({ width: i }));
    });
  }

  /** Sync button states with the navigation history. */
  refresh(): void {
    this.backButton.disabled = !this.view.history.canBack;
    this.forwardButton.disabled = !this.view.history.canForward;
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

  private toggleOutline(): void {
    const open = !this.body.hasClass("has-outline");
    this.body.toggleClass("has-outline", open);
    if (open) void this.loadOutline();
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
