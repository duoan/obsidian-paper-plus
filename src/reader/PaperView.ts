import { FileView, Platform, TFile, type WorkspaceLeaf } from "obsidian";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import type { EventBus, PDFFindController, PDFLinkService, PDFViewer } from "pdfjs-dist/web/pdf_viewer.mjs";
import type PaperPlusPlugin from "../main";
import { S } from "../strings";
import { attachDarkRenderer, type DarkRenderer } from "../theme/darkRenderer";
import { NavigationHistory, type ViewLocation } from "./history";
import { locateInPages, type PageBox } from "./location";
import { getPdfjs } from "./pdfjs";
import { clampPage, parseSubpath } from "./subpath";
import { Toolbar } from "./toolbar";
import { VIEW_TYPE } from "./viewType";

export { VIEW_TYPE };

const PRESET_SCALES = new Set(["auto", "page-fit", "page-width", "page-actual"]);

export class PaperView extends FileView {
  pdfDocument: PDFDocumentProxy | null = null;
  readonly pdfViewer: PDFViewer;
  readonly eventBus: EventBus;
  readonly linkService: PDFLinkService;
  readonly findController: PDFFindController;
  /** The scrolling element that holds the pages. */
  readonly container: HTMLDivElement;
  /** In-document back/forward for link, outline and page-number jumps. */
  readonly history = new NavigationHistory();
  readonly toolbar: Toolbar;
  readonly dark: DarkRenderer;

  private readonly messageEl: HTMLDivElement;
  private loadingTask: PDFDocumentLoadingTask | null = null;
  /** Bumped on every load/unload so a slow load for an old file can't win. */
  private loadToken = 0;
  private ready = false;
  private readyCallbacks: (() => void)[] = [];
  private pendingPage: number | null = null;

  constructor(leaf: WorkspaceLeaf, readonly plugin: PaperPlusPlugin) {
    super(leaf);
    this.navigation = true;
    this.containerEl.addClass("pp-view");
    this.contentEl.addClass("pp-view-content");
    const toolbarHost = this.contentEl.createDiv({ cls: "pp-toolbar-host" });
    const body = this.contentEl.createDiv({ cls: "pp-body" });
    const outlineEl = body.createDiv({ cls: "pp-outline" });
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
      // Record image positions for the dark-mode pass without adding right-click image elements.
      imagesRightClickMinSize: Number.MAX_SAFE_INTEGER,
      enableDetailCanvas: false,
      maxCanvasPixels: Platform.isMobile ? 8_388_608 : 16_777_216,
      supportsPinchToZoom: true,
    });
    this.linkService.setViewer(this.pdfViewer);
    body.appendChild(this.container);
    this.eventBus.on("pagesinit", this.onPagesInit);
    this.toolbar = new Toolbar(this, toolbarHost, body, outlineEl);
    this.dark = attachDarkRenderer(this, plugin);
    this.toolbar.updateDarkButton();
  }

  /** Builds the link service. Kept as a seam so citation handling can supply its own. */
  protected createLinkService(): PDFLinkService {
    const { viewer } = getPdfjs();
    const service = new viewer.PDFLinkService({
      eventBus: this.eventBus,
      externalLinkTarget: viewer.LinkTarget.BLANK,
      externalLinkRel: "noopener noreferrer nofollow",
    });
    // Every destination jump (in-page links, outline, jumpTo) records where we were, so Back returns there.
    const goToDestination = service.goToDestination.bind(service);
    service.goToDestination = async (dest) => {
      if (this.pdfDocument) this.history.push(this.currentLocation());
      this.toolbar?.refresh();
      return goToDestination(dest);
    };
    return service;
  }

  onload(): void {
    super.onload();
    this.registerEvent(this.app.workspace.on("css-change", () => this.dark.refresh()));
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

  async onLoadFile(file: TFile): Promise<void> {
    const token = ++this.loadToken;
    this.showMessage(null);
    let data: ArrayBuffer;
    try {
      data = await this.app.vault.readBinary(file);
    } catch (e) {
      console.error("Paper Plus: could not read", file.path, e);
      if (token === this.loadToken) this.showMessage(S.fileNotAvailable);
      return;
    }
    if (token !== this.loadToken) return;

    const task = getPdfjs().lib.getDocument({ data: new Uint8Array(data), enableHWA: false });
    this.loadingTask = task;
    let doc: PDFDocumentProxy;
    try {
      doc = await task.promise;
    } catch (e) {
      console.error("Paper Plus: could not open", file.path, e);
      if (token === this.loadToken) this.showMessage(S.pdfLoadFailed);
      return;
    }
    if (token !== this.loadToken) {
      void task.destroy();
      return;
    }
    this.pdfDocument = doc;
    this.dark.refresh(); // the per-paper "original colours" choice depends on the file
    this.pdfViewer.setDocument(doc);
    this.linkService.setDocument(doc, null);
  }

  async onUnloadFile(_file: TFile): Promise<void> {
    this.loadToken++;
    this.ready = false;
    this.pendingPage = null;
    this.pdfViewer.setDocument(null);
    this.linkService.setDocument(null, null);
    this.pdfDocument = null;
    this.history.clear();
    this.toolbar.documentChanged(null);
    const task = this.loadingTask;
    this.loadingTask = null;
    await task?.destroy();
  }

  async onClose(): Promise<void> {
    this.eventBus.off("pagesinit", this.onPagesInit);
    await super.onClose();
  }

  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    const subpath = (state as { subpath?: unknown } | null)?.subpath;
    const { page } = parseSubpath(typeof subpath === "string" ? subpath : undefined);
    if (page === undefined) return;
    if (this.ready) this.goToPage(page);
    else this.pendingPage = page;
  }

  onResize(): void {
    if (!this.pdfDocument) return;
    const scale = this.pdfViewer.currentScaleValue;
    // Re-apply preset scales so "fit width" tracks the pane width.
    if (PRESET_SCALES.has(scale)) this.pdfViewer.currentScaleValue = scale;
    else this.pdfViewer.update();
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
  jumpTo(dest: string | unknown[]): void {
    void this.linkService.goToDestination(dest);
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

  private readonly onPagesInit = (): void => {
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
