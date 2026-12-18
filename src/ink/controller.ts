import type { Viewport } from "../annotations/geometry";
import type { StoreAction, UndoTarget } from "../annotations/undo";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { PaperRecords } from "../store/paperRecords";
import { drawInk } from "./layer";
import type { Stroke } from "./model";

interface PageViewLike {
  div?: HTMLElement;
  viewport?: Viewport & { clone(opts: { scale: number }): Viewport };
}

/** Ink for the paper open in one PaperView: storage, drawing, and undoable add/erase. */
export class InkController {
  /** The paper's strokes: its store once loaded, and the strokes drawn while it loads. */
  private readonly data: PaperRecords<"ink">;
  private unsubscribe: (() => void) | null = null;
  /** Applies undo/redo steps from the view's edit history to this paper's ink. */
  readonly undoTarget: UndoTarget = { apply: (action) => this.apply(action as StoreAction<Stroke>) };

  constructor(
    private readonly view: PaperView,
    plugin: PaperPlusPlugin,
  ) {
    this.data = new PaperRecords(plugin.stores, "ink", () => this.redrawAll());
    const onRendered = (e: { pageNumber: number }): void => this.drawPage(e.pageNumber);
    view.eventBus.on("pagerendered", onRendered);
    view.register(() => view.eventBus.off("pagerendered", onRendered));
  }

  /** Load a paper's ink under its key (still being worked out). Strokes can be drawn from now on. */
  async open(key: Promise<string>, pdfPath: string): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    const opened = await this.data.open(key, pdfPath);
    if (!opened || this.data.store !== opened.store) return; // closed or replaced meanwhile
    this.unsubscribe = opened.store.onChange(() => this.redrawAll());
    this.redrawAll();
  }

  async close(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    await this.data.close();
  }

  all(): Stroke[] {
    return this.data.records?.all() ?? [];
  }

  /** Save a new stroke as one undo step. */
  add(stroke: Stroke): Stroke | null {
    const records = this.data.records;
    if (!records) return null;
    const saved = records.put(stroke);
    this.view.edits.record(this.undoTarget, [{ before: null, after: saved }]);
    return saved;
  }

  /** Erase strokes (any device's) as one undo step. */
  erase(ids: string[]): void {
    const records = this.data.records;
    if (!records) return;
    const changes = ids.flatMap((id) => {
      const before = records.get(id);
      if (!before) return [];
      records.remove(id);
      return [{ before, after: null }];
    });
    this.view.edits.record(this.undoTarget, changes);
  }

  redrawAll(): void {
    const numPages = this.view.pdfDocument?.numPages ?? 0;
    const byPage = new Map<number, Stroke[]>();
    for (const s of this.all()) byPage.set(s.page, [...(byPage.get(s.page) ?? []), s]);
    for (let page = 1; page <= numPages; page++) {
      const pv = this.pageView(page);
      // Draw on rendered pages, and clear pages whose last stroke went away.
      if (pv?.div?.querySelector(":scope > .canvasWrapper")) this.drawPageWith(page, byPage.get(page) ?? []);
    }
  }

  drawPage(page: number): void {
    this.drawPageWith(
      page,
      this.all().filter((s) => s.page === page),
    );
  }

  pageView(page: number): PageViewLike | undefined {
    return this.view.pdfViewer.getPageView(page - 1) as PageViewLike | undefined;
  }

  private drawPageWith(page: number, strokes: Stroke[]): void {
    const pv = this.pageView(page);
    if (!pv?.div || !pv.viewport) return;
    drawInk(pv.div, pv.viewport.clone({ scale: 1 }), strokes);
  }

  private apply(action: StoreAction<Stroke>): void {
    const records = this.data.records;
    if (!records) return;
    if ("put" in action) records.put(action.put);
    else records.remove(action.remove);
  }
}
