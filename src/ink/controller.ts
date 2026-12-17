import type { Viewport } from "../annotations/geometry";
import type { StoreAction, UndoTarget } from "../annotations/undo";
import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import type { RecordStore } from "../store/recordStore";
import { drawInk } from "./layer";
import type { Stroke } from "./model";

interface PageViewLike {
  div?: HTMLElement;
  viewport?: Viewport & { clone(opts: { scale: number }): Viewport };
}

/** Ink for the paper open in one PaperView: storage, drawing, and undoable add/erase. */
export class InkController {
  store: RecordStore<Stroke> | null = null;
  private key: string | null = null;
  private token = 0;
  private unsubscribe: (() => void) | null = null;
  /** Applies undo/redo steps from the view's edit history to this paper's ink. */
  readonly undoTarget: UndoTarget = { apply: (action) => this.apply(action as StoreAction<Stroke>) };

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
  ) {
    const onRendered = (e: { pageNumber: number }): void => this.drawPage(e.pageNumber);
    view.eventBus.on("pagerendered", onRendered);
    view.register(() => view.eventBus.off("pagerendered", onRendered));
  }

  async open(key: string, pdfPath: string): Promise<void> {
    await this.close();
    const token = ++this.token;
    const store = await this.plugin.stores.acquire("ink", key, pdfPath);
    if (token !== this.token) {
      void this.plugin.stores.release("ink", key);
      return;
    }
    this.plugin.stores.reportIfFailing("ink", key);
    this.store = store;
    this.key = key;
    this.unsubscribe = store.onChange(() => this.redrawAll());
    this.redrawAll();
  }

  async close(): Promise<void> {
    this.token++;
    this.unsubscribe?.();
    this.unsubscribe = null;
    const key = this.key;
    this.store = null;
    this.key = null;
    if (key) await this.plugin.stores.release("ink", key);
  }

  all(): Stroke[] {
    return this.store?.all() ?? [];
  }

  /** Save a new stroke as one undo step. */
  add(stroke: Stroke): Stroke | null {
    if (!this.store) return null;
    const saved = this.store.put(stroke);
    this.view.edits.record(this.undoTarget, [{ before: null, after: saved }]);
    return saved;
  }

  /** Erase strokes (any device's) as one undo step. */
  erase(ids: string[]): void {
    const store = this.store;
    if (!store) return;
    const changes = ids.flatMap((id) => {
      const before = store.get(id);
      if (!before) return [];
      store.remove(id);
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
    if (!this.store) return;
    if ("put" in action) this.store.put(action.put);
    else this.store.remove(action.remove);
  }
}
