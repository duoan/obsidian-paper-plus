import type { TFile } from "obsidian";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type PaperPlusPlugin from "../main";
import { findNoteForPdf } from "../library/paperNote";
import { identifyDocument } from "../reader/identify";
import type { PaperView } from "../reader/PaperView";
import { newId } from "../store/log";
import { paperKeyFor } from "../store/paperKey";
import { RecordStore } from "../store/recordStore";
import { obsidianVaultIO } from "../store/vaultIO";
import { decodeAnnotations, encodeAnnotations } from "./codec";
import { colorName } from "./colors";
import type { Viewport } from "./geometry";
import { drawAnnotations } from "./layer";
import type { Annotation, AnnotationKind } from "./model";
import { currentRange, selectionByPage, SelectionBar } from "./selection";

interface PageViewLike {
  div?: HTMLElement;
  viewport?: Viewport;
}

/** Annotations for the paper open in one PaperView: storage, drawing, and creating from selections. */
export class AnnotationController {
  store: RecordStore<Annotation> | null = null;
  paperKey: string | null = null;
  readonly selectionBar: SelectionBar;
  private token = 0;
  private unsubscribe: (() => void) | null = null;
  /** Hooks for later features (editor, notes) to react to created annotations. */
  onCreated: ((created: Annotation[], opts: { comment: boolean }) => void) | null = null;
  onNoteClick: ((a: Annotation, el: HTMLElement) => void) | null = null;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
  ) {
    const onRendered = (e: { pageNumber: number }): void => this.drawPage(e.pageNumber);
    view.eventBus.on("pagerendered", onRendered);
    view.register(() => view.eventBus.off("pagerendered", onRendered));
    this.selectionBar = new SelectionBar(view, plugin, {
      highlight: (color) => this.createFromSelection("highlight", color),
      underline: (color) => this.createFromSelection("underline", color),
      comment: (color) => this.createFromSelection("highlight", color, { comment: true }),
    });
  }

  /** Load the annotations of a newly opened document. */
  async open(doc: PDFDocumentProxy, file: TFile): Promise<void> {
    await this.close();
    const token = ++this.token;
    const key = findNoteForPdf(this.plugin.app, file)?.key ?? paperKeyFor(await identifyDocument(doc, file.name), file.name);
    if (token !== this.token) return;
    const store = new RecordStore<Annotation>(obsidianVaultIO(this.plugin.app), `${this.plugin.settings.dataFolder}/${key}`, "annotations", this.plugin.deviceId, {
      encode: (records) =>
        encodeAnnotations(records, {
          pdfPath: this.view.file?.path ?? file.path,
          paperKey: key,
          deviceId: this.plugin.deviceId,
          colorName: (hex) => colorName(hex, this.plugin.settings.palette),
        }),
      decode: decodeAnnotations,
    });
    await store.load();
    if (token !== this.token) return;
    this.store = store;
    this.paperKey = key;
    this.unsubscribe = store.onChange(() => this.redrawAll());
    this.redrawAll();
  }

  /** Save pending edits and forget the document. */
  async close(): Promise<void> {
    this.token++;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.selectionBar.hide();
    const store = this.store;
    this.store = null;
    this.paperKey = null;
    await store?.flush();
  }

  all(): Annotation[] {
    return this.store?.all() ?? [];
  }

  hasSelection(): boolean {
    return !!this.store && !!currentRange(this.view);
  }

  /** Turn the current selection into one annotation per page it covers. */
  createFromSelection(kind: AnnotationKind, color: string, opts: { comment?: boolean } = {}): Annotation[] {
    const store = this.store;
    const range = currentRange(this.view);
    if (!store || !range) return [];
    const now = Date.now();
    const created = selectionByPage(this.view, range).map((sel) =>
      store.put({ id: newId(), ts: 0, kind, page: sel.page, rects: sel.rects, color, quote: sel.quote, created: now, author: this.plugin.deviceId }),
    );
    activeDocument.getSelection()?.removeAllRanges();
    this.selectionBar.hide();
    if (created.length) this.onCreated?.(created, { comment: !!opts.comment });
    return created;
  }

  redrawAll(): void {
    const numPages = this.view.pdfDocument?.numPages ?? 0;
    const byPage = new Map<number, Annotation[]>();
    for (const a of this.all()) {
      const list = byPage.get(a.page) ?? [];
      list.push(a);
      byPage.set(a.page, list);
    }
    for (let page = 1; page <= numPages; page++) {
      const pv = this.pageView(page);
      if (pv?.div?.querySelector(":scope > .canvasWrapper")) this.drawPageWith(page, byPage.get(page) ?? []);
    }
  }

  drawPage(page: number): void {
    this.drawPageWith(
      page,
      this.all().filter((a) => a.page === page),
    );
  }

  pageView(page: number): PageViewLike | undefined {
    return this.view.pdfViewer.getPageView(page - 1) as PageViewLike | undefined;
  }

  private drawPageWith(page: number, annotations: Annotation[]): void {
    const pv = this.pageView(page);
    if (!pv?.div || !pv.viewport) return;
    drawAnnotations(pv.div, pv.viewport, annotations, (a, el) => this.onNoteClick?.(a, el));
  }
}
