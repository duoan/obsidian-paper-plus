import { FileView, Notice, Platform, Scope, TFile, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import type { EventBus, PDFFindController, PDFViewer } from "pdfjs-dist/web/pdf_viewer.mjs";
import { AnnotationController } from "../annotations/controller";
import type { Dest } from "../citations/click";
import { CitationController } from "../citations/controller";
import { createCitationLinkService, type CitationLinkService } from "../citations/linkService";
import type PaperPlusPlugin from "../main";
import { S } from "../strings";
import { attachDarkRenderer, type DarkRenderer } from "../theme/darkRenderer";
import { NavigationHistory, type ViewLocation } from "./history";
import { locateInPages, type PageBox } from "./location";
import { pageFromState, resizeAction, wheelZoomFactor, zoomOrigin } from "./viewHelpers";
import { getPdfjs } from "./pdfjs";
import { pdfTasks } from "./pdfTasks";
import { clampPage, parseSubpath } from "./subpath";
import { Toolbar } from "./toolbar";
import { AnnotationList } from "./annotationList";
import { Sidebar } from "./sidebar";
import { VIEW_TYPE } from "./viewType";
import { EditHistory } from "../annotations/undo";
import { InkController } from "../ink/controller";
import { InkTools } from "../ink/input";
import { midpoint, pinchPair, pinchScale, type TouchPair } from "./pinch";
import { isAnnotatedCopy } from "../export/name";
import { StoreLoadError } from "../store/paperRecords";
import { PageInit } from "./pageInit";
import { isDrawTool, ToolState, type ReaderTool } from "./tools";
import { ANNOTATION_TOOLS } from "../settings";

export { VIEW_TYPE };


/** How long closing a paper waits for pdf.js to finish fetching its pages (normally a few milliseconds). */
const PAGE_INIT_WAIT_MS = 2000;

export class PaperView extends FileView {
  pdfDocument: PDFDocumentProxy | null = null;
  readonly pdfViewer: PDFViewer;
  readonly eventBus: EventBus;
  readonly linkService: CitationLinkService;
  readonly findController: PDFFindController;
  /** The scrolling element that holds the pages. */
  readonly container: HTMLDivElement;
  /** In-document back/forward for link, outline and page-number jumps. */
  readonly history = new NavigationHistory();
  /** Undo/redo of annotation and ink edits for the open paper (session only). */
  readonly edits = new EditHistory();
  /** The active tool (Zotero's tools and the drawing tools): one at a time, or none. */
  readonly tools = new ToolState();
  readonly toolbar: Toolbar;
  readonly dark: DarkRenderer;
  /** Created in onload, so a view that is never loaded leaves no document listeners behind. */
  citations: CitationController | null = null;
  annotations: AnnotationController | null = null;
  /** The left sidebar: annotations and outline. */
  readonly sidebar: Sidebar;
  ink: InkController | null = null;
  inkTools: InkTools | null = null;

  private readonly messageEl: HTMLDivElement;
  private loadingTask: PDFDocumentLoadingTask | null = null;
  /** Bumped on every load/unload so a slow load for an old file can't win. */
  private loadToken = 0;
  private ready = false;
  private readyCallbacks: (() => void)[] = [];
  private pendingPage: number | null = null;
  private readonly pageInit = new PageInit();

  constructor(leaf: WorkspaceLeaf, readonly plugin: PaperPlusPlugin) {
    super(leaf);
    this.navigation = true;
    this.containerEl.addClass("pp-view");
    this.contentEl.addClass("pp-view-content");
    const toolbarHost = this.contentEl.createDiv({ cls: "pp-toolbar-host" });
    const body = this.contentEl.createDiv({ cls: "pp-body" });
    this.sidebar = new Sidebar(body.createDiv({ cls: "pp-outline pp-sidebar" }), body);
    this.messageEl = body.createDiv({ cls: "pp-message" });
    // Built detached and attached after PDFViewer exists: pdf.js rejects an attached container
    // that isn't absolutely positioned, and a view rebuilt while the plugin is (re)loading can be
    // constructed before styles.css (which positions it) is injected.
    this.container = createDiv({ cls: "pp-container" });
    const viewerEl = this.container.createDiv({ cls: "pdfViewer" });

    const { lib, viewer } = getPdfjs();
    this.eventBus = new viewer.EventBus();
    this.linkService = this.createLinkService();
    this.findController = new viewer.PDFFindController({ eventBus: this.eventBus, linkService: this.linkService });
    this.pdfViewer = new viewer.PDFViewer({
      container: this.container,
      viewer: viewerEl,
      eventBus: this.eventBus,
      linkService: this.linkService,
      findController: this.findController,
      textLayerMode: 1,
      annotationMode: lib.AnnotationMode.ENABLE,
      // Paper+ draws its own annotations. pdf.js's editor would listen for drags and drops on the whole Obsidian
      // window, throwing on each drag and pasting images dropped anywhere (a note, the ribbon) onto this PDF.
      annotationEditorMode: lib.AnnotationEditorType.DISABLE,
      // Record image positions for the dark-mode pass without adding right-click image elements.
      imagesRightClickMinSize: Number.MAX_SAFE_INTEGER,
      enableDetailCanvas: false,
      // An iPad's canvas memory is smaller: half the desktop's pixels per page.
      maxCanvasPixels: Platform.isMobile ? 8_388_608 : 16_777_216,
      supportsPinchToZoom: true,
    });
    this.linkService.setViewer(this.pdfViewer);
    body.appendChild(this.container);
    this.eventBus.on("pagesinit", this.onPagesInit);
    this.eventBus.on("pagerendered", this.onPageRendered);
    this.eventBus.on("pagesloaded", this.onPagesLoaded);
    // Saved with the layout (getState), so a restart or tab history returns to the same page.
    this.eventBus.on("pagechanging", () => this.app.workspace.requestSaveLayout());
    this.toolbar = new Toolbar(this, toolbarHost, body, this.sidebar.outlineEl);
    this.tools.onChange((tool) => this.showTool(tool));
    this.dark = attachDarkRenderer(this, plugin);
    this.toolbar.updateDarkButton();
    this.scope = new Scope(this.app.scope);
    this.scope.register(["Mod"], "z", () => this.undoKey(false));
    this.scope.register(["Mod", "Shift"], "z", () => this.undoKey(true));
    this.scope.register(["Mod"], "f", () => {
      this.toolbar.openSearch();
      return false;
    });
  }

  /** Container classes the tools' styles and pointer handling go by. */
  private showTool(tool: ReaderTool | null): void {
    const c = this.container;
    c.toggleClass("pp-tool-ink", isDrawTool(tool));
    c.toggleClass("pp-tool-eraser", tool === "eraser");
    c.toggleClass("pp-tool-laser", tool === "laser");
    for (const t of ANNOTATION_TOOLS) c.toggleClass(`pp-tool-${t}`, tool === t);
  }

  /** Mod+Z / Mod+Shift+Z: annotation undo/redo, except while typing in a field. */
  private undoKey(redo: boolean): boolean {
    // Typing keeps its own undo: inputs, text areas, and anything editable (text boxes are plaintext-only).
    const active = activeDocument.activeElement as HTMLElement | null;
    if (active?.matches("input, textarea") || active?.isContentEditable) return true;
    if (redo) this.edits.redo();
    else this.edits.undo();
    return false;
  }

  /** A link service whose internal-link clicks go through the citation controller first. */
  protected createLinkService(): CitationLinkService {
    const { viewer } = getPdfjs();
    const Service = createCitationLinkService(viewer.PDFLinkService, (dest) => this.onLinkDestination(dest));
    return new Service({
      eventBus: this.eventBus,
      // External links get target=_blank, which Obsidian opens in the system browser.
      externalLinkTarget: viewer.LinkTarget.BLANK,
      externalLinkRel: "noopener noreferrer nofollow",
    });
  }

  /** The point under the pointer or fingers, as pdf.js's updateScale wants it, so zoom stays anchored there. */
  private zoomOrigin(client: [number, number]): [number, number] {
    return zoomOrigin(client, this.container.getBoundingClientRect(), this.pdfViewer.containerTopLeft);
  }

  /** Two fingers pinch to zoom around their midpoint (iPad); one finger keeps scrolling natively. */
  private registerPinch(): void {
    let pinch: { start: TouchPair; startScale: number } | null = null;
    const pair = (e: TouchEvent): TouchPair | null =>
      pinchPair(
        Array.from(e.touches, (t) => ({
          clientX: t.clientX,
          clientY: t.clientY,
          touchType: (t as Touch & { touchType?: string }).touchType,
          inside: this.container.contains(t.target as Node | null), // a touch target is always a DOM node
        })),
        this.inkTools?.busy ?? false,
      );
    this.registerDomEvent(this.container, "touchstart", (e) => {
      const p = pair(e);
      pinch = p && this.pdfDocument ? { start: p, startScale: this.pdfViewer.currentScale } : null;
    });
    this.registerDomEvent(
      this.container,
      "touchmove",
      (e) => {
        const p = pair(e);
        if (!pinch) return;
        if (!p) {
          pinch = null; // the Pencil came down or a finger lifted: no longer a pinch
          return;
        }
        e.preventDefault();
        const target = pinchScale(pinch.startScale, pinch.start, p);
        const current = this.pdfViewer.currentScale;
        if (Math.abs(target - current) < 0.01) return; // pdf.js rounds scales to 0.01
        this.pdfViewer.updateScale({ scaleFactor: target / current, origin: this.zoomOrigin(midpoint(p)), drawingDelay: 400 });
      },
      { passive: false },
    );
    const end = (e: TouchEvent): void => {
      if (e.touches.length < 2) pinch = null;
    };
    this.registerDomEvent(this.container, "touchend", end);
    this.registerDomEvent(this.container, "touchcancel", end);
  }

  onload(): void {
    super.onload();
    this.registerEvent(this.app.workspace.on("css-change", () => this.dark.refresh()));
    // Trackpad pinch arrives as ctrl+wheel on macOS; ctrl/⌘+mouse wheel zooms too, around the pointer.
    this.registerDomEvent(
      this.container,
      "wheel",
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || !this.pdfDocument) return;
        e.preventDefault();
        this.pdfViewer.updateScale({ scaleFactor: wheelZoomFactor(e), origin: this.zoomOrigin([e.clientX, e.clientY]), drawingDelay: 400 });
      },
      { passive: false },
    );
    this.registerPinch();
    this.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape" && this.tools.active) this.tools.set(null);
    });
    this.citations = new CitationController(this, this.plugin);
    this.citations.reset(this.pdfDocument);
    this.annotations = new AnnotationController(this, this.plugin);
    const list = new AnnotationList(this, this.sidebar);
    this.register(this.annotations.onAnnotationsChanged(() => list.changed()));
    this.ink = new InkController(this, this.plugin);
    this.inkTools = new InkTools(this, this.plugin);
    if (this.pdfDocument && this.file) void this.openPaperData(this.pdfDocument, this.file);
  }

  private onLinkDestination(dest: Dest): boolean {
    if (this.citations) return this.citations.handleDestination(dest);
    this.jumpTo(dest);
    return true;
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getIcon(): string {
    return "book-open";
  }

  canAcceptExtension(extension: string): boolean {
    return extension === "pdf";
  }

  /**
   * Annotations and ink load together, under the key the annotations controller works out. The pages show (and the
   * tools work) before that: marks made meanwhile wait in the controllers and are saved once their store has loaded.
   * An exported copy (x.annotated.pdf) already has them drawn into the PDF, and shares the paper's arXiv id: it opens
   * as a plain PDF, without the paper's live annotations, so they're neither shown twice nor relinked to the copy.
   */
  private async openPaperData(doc: PDFDocumentProxy, file: TFile): Promise<void> {
    const { annotations, ink } = this;
    if (isAnnotatedCopy(file.path) || !annotations || !ink) return;
    const key = annotations.keyFor(doc, file);
    const results = await Promise.allSettled([annotations.open(doc, file, key), ink.open(key, file.path)]);
    const kinds = ["annotations", "ink"] as const;
    const failures = results.flatMap((r, i) => (r.status === "rejected" ? [{ kind: kinds[i], error: r.reason as unknown }] : []));
    const first = failures[0];
    if (!first) return;
    const unsaved = failures.reduce<number>((n, f) => n + (f.error instanceof StoreLoadError ? f.error.unsaved : 0), 0);
    const what = failures.map((f) => f.kind).join(" and ");
    const message = first.error instanceof Error ? first.error.message : String(first.error);
    // Once the view has moved on, only lost marks are worth a notice.
    if (this.file === file || unsaved) new Notice(S.dataUnreadable(what, file.basename, message, unsaved), 10000);
  }

  async onLoadFile(file: TFile): Promise<void> {
    const token = ++this.loadToken;
    this.showMessage(null);
    let data: ArrayBuffer;
    try {
      data = await this.app.vault.readBinary(file);
    } catch (e) {
      console.error("Paper+: could not read", file.path, e);
      if (token === this.loadToken) this.showMessage(S.fileNotAvailable);
      return;
    }
    if (token !== this.loadToken) return;

    let task: PDFDocumentLoadingTask | null = null;
    let doc: PDFDocumentProxy;
    try {
      task = await pdfTasks.open(() => getPdfjs().lib.getDocument({ data: new Uint8Array(data), enableHWA: false }));
      if (token !== this.loadToken) {
        void pdfTasks.destroy(task);
        return;
      }
      this.loadingTask = task;
      doc = await task.promise;
    } catch (e) {
      if (token !== this.loadToken) return; // closed or replaced while loading, which cancels the load
      console.error("Paper+: could not open", file.path, e);
      this.showMessage(S.pdfLoadFailed);
      return;
    }
    if (token !== this.loadToken) {
      void pdfTasks.destroy(task);
      return;
    }
    this.pdfDocument = doc;
    this.dark.refresh(); // the per-paper "original colours" choice depends on the file
    this.pdfViewer.setDocument(doc);
    this.pageInit.loading();
    void this.pagesPromise()?.catch(() => undefined); // pdf.js itself logs why a document fails to open
    this.linkService.setDocument(doc, null);
    this.citations?.reset(doc);
    void this.openPaperData(doc, file);
  }

  async onUnloadFile(_file: TFile): Promise<void> {
    this.loadToken++;
    // Destroying the document while pdf.js fetches its pages makes pdf.js log an error per page; it takes ms.
    await this.pageInit.settle(() => this.pagesPromise(), PAGE_INIT_WAIT_MS);
    this.pageInit.cleared();
    this.ready = false;
    this.pendingPage = null;
    this.pdfViewer.setDocument(null);
    this.linkService.setDocument(null, null);
    this.pdfDocument = null;
    this.citations?.reset(null);
    this.tools.set(null);
    await Promise.all([this.annotations?.close(), this.ink?.close()]);
    this.history.clear();
    this.edits.clear();
    this.toolbar.documentChanged(null);
    const task = this.loadingTask;
    this.loadingTask = null;
    if (task) await pdfTasks.destroy(task);
  }

  async onClose(): Promise<void> {
    this.eventBus.off("pagesinit", this.onPagesInit);
    this.eventBus.off("pagerendered", this.onPageRendered);
    this.eventBus.off("pagesloaded", this.onPagesLoaded);
    await super.onClose();
  }

  getState(): Record<string, unknown> {
    const state = super.getState();
    if (this.ready) state.page = this.pdfViewer.currentPageNumber;
    return state;
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    await super.setState(state, result);
    const page = pageFromState(state);
    if (page === undefined) return;
    if (this.ready) this.goToPage(page);
    else this.pendingPage = page;
  }

  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    const subpath = (state as { subpath?: unknown } | null)?.subpath;
    const { page, ann } = parseSubpath(typeof subpath === "string" ? subpath : undefined);
    if (page !== undefined) {
      if (this.ready) this.goToPage(page);
      else this.pendingPage = page;
    }
    if (ann) this.onDocumentReady(() => this.annotations?.focus(ann));
  }

  onResize(): void {
    if (!this.pdfDocument) return;
    const scale = this.pdfViewer.currentScaleValue;
    const action = resizeAction(scale, this.container.clientWidth, this.container.clientHeight);
    // Re-apply fit modes so "fit width" tracks the pane width.
    if (action === "refit") this.pdfViewer.currentScaleValue = scale;
    else if (action === "update") this.pdfViewer.update();
  }

  goToPage(page: number): void {
    if (!this.pdfDocument) return;
    this.pdfViewer.currentPageNumber = clampPage(page, this.pdfDocument.numPages);
  }

  /** Where the top of the viewport is now. */
  currentLocation(): ViewLocation {
    const boxes: PageBox[] = [];
    const numPages = this.pdfDocument?.numPages ?? 0;
    for (let page = 1; page <= numPages; page++) {
      const div = this.pageDiv(page);
      if (!div) break;
      boxes.push({ top: div.offsetTop, height: div.offsetHeight });
    }
    return locateInPages(this.container.scrollTop, boxes);
  }

  goToLocation(loc: ViewLocation): void {
    if (!this.pdfDocument) return;
    const page = clampPage(loc.page, this.pdfDocument.numPages);
    const div = this.pageDiv(page);
    if (!div) return this.goToPage(page);
    this.container.scrollTop = div.offsetTop + loc.yRatio * div.offsetHeight;
  }

  /** The page's element (pdf.js types getPageView as any). */
  pageDiv(page: number): HTMLDivElement | undefined {
    const pageView = this.pdfViewer.getPageView(page - 1) as { div?: HTMLDivElement } | undefined;
    return pageView?.div;
  }

  /** Jump to a PDF destination (named or explicit), recording the current location for Back. */
  jumpTo(dest: Dest): void {
    if (this.pdfDocument) this.history.push(this.currentLocation());
    this.toolbar.refresh();
    void this.linkService.goToDestinationDirect(dest);
  }

  /** Toggle this paper between theme colours and its original colours (remembered per file). */
  async toggleOriginalColors(): Promise<void> {
    if (!this.file) return;
    const paths = this.plugin.settings.originalColorPaths;
    const i = paths.indexOf(this.file.path);
    if (i >= 0) paths.splice(i, 1);
    else paths.push(this.file.path);
    await this.plugin.saveSettings();
    this.dark.refresh();
  }

  isOriginalColors(): boolean {
    return !!this.file && this.plugin.settings.originalColorPaths.includes(this.file.path);
  }

  goBack(): void {
    const loc = this.history.back(this.currentLocation());
    if (loc) this.goToLocation(loc);
    this.toolbar.refresh();
  }

  goForward(): void {
    const loc = this.history.forward(this.currentLocation());
    if (loc) this.goToLocation(loc);
    this.toolbar.refresh();
  }

  /** Runs `cb` once the current document's pages exist (immediately if they already do). */
  onDocumentReady(cb: () => void): void {
    if (this.ready) cb();
    else this.readyCallbacks.push(cb);
  }

  /** Resolves once pdf.js has fetched every page of the shown document; rejects if the document fails to open. */
  private pagesPromise(): Promise<void> | null {
    return this.pdfViewer.pagesPromise as Promise<void> | null;
  }

  private readonly onPageRendered = (): void => this.pageInit.pageRendered();
  private readonly onPagesLoaded = (): void => this.pageInit.pagesLoaded();

  private readonly onPagesInit = (): void => {
    // pdf.js now fetches every page: at once if the viewer is hidden, else after the first page renders.
    this.pageInit.started(activeDocument.visibilityState === "hidden" || !this.container.offsetParent);
    this.pdfViewer.currentScaleValue = "page-width";
    this.ready = true;
    this.toolbar.documentChanged(this.pdfDocument);
    if (this.pendingPage !== null) {
      this.goToPage(this.pendingPage);
      this.pendingPage = null;
    }
    const callbacks = this.readyCallbacks;
    this.readyCallbacks = [];
    for (const cb of callbacks) cb();
  };

  private showMessage(text: string | null): void {
    this.messageEl.setText(text ?? "");
    this.messageEl.toggleClass("is-visible", text !== null);
    this.container.toggleClass("is-hidden", text !== null);
  }
}
