import { Notice, type TFile } from "obsidian";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type PaperPlusPlugin from "../main";
import { ensurePaperNote, findNoteForPdf, findPaperNote, notePdfPath } from "../library/paperNote";
import { identifyDocument } from "../reader/identify";
import type { PaperView } from "../reader/PaperView";
import { newId } from "../store/log";
import { fallbackKey, paperKeyFor } from "../store/paperKey";
import type { RecordStore } from "../store/recordStore";
import { S } from "../strings";
import { AnnotationEditor } from "./editor";
import { fractionsFromPdfRect, hitTest, pdfPointFromFraction, type Viewport } from "./geometry";
import { annotationLayer, drawAnnotations } from "./layer";
import type { Annotation, AnnotationKind } from "./model";
import { currentRange, selectionByPage, SelectionBar } from "./selection";
import type { Change, StoreAction, UndoTarget } from "./undo";

interface PageViewLike {
  div?: HTMLElement;
  viewport?: Viewport;
}

/** Annotations for the paper open in one PaperView: storage, drawing, and creating from selections. */
export class AnnotationController {
  store: RecordStore<Annotation> | null = null;
  paperKey: string | null = null;
  readonly selectionBar: SelectionBar;
  readonly editor: AnnotationEditor;
  /** Applies undo/redo steps from the view's edit history to this paper's annotations. */
  private readonly undoTarget: UndoTarget = { apply: (action) => this.apply(action as StoreAction<Annotation>) };
  /** When on, the next click on a page places a sticky note. */
  noteTool = false;
  private token = 0;
  private down: { x: number; y: number } | null = null;
  private doc: PDFDocumentProxy | null = null;
  private pendingFocus: string | null = null;
  private flash: { id: string; until: number } | null = null;
  private creatingNote: Promise<unknown> | null = null;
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
    this.editor = new AnnotationEditor(view, plugin, this);
    this.onNoteClick = (a, el) => {
      const r = el.getBoundingClientRect();
      this.editor.show(a, { x: r.left + r.width / 2, y: r.bottom });
    };
    this.onCreated = (created, opts) => {
      const first = created[0];
      if (opts.comment && first) this.showEditorFor(first, { focus: true });
      void this.ensureNote();
    };
    view.registerDomEvent(view.container, "pointerdown", (e) => {
      this.down = { x: e.clientX, y: e.clientY };
    });
    view.registerDomEvent(view.container, "click", (e) => this.onClick(e));
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape" && this.noteTool) this.setNoteTool(false);
    });
  }

  get(id: string): Annotation | undefined {
    return this.store?.get(id);
  }

  /** Change an annotation; records an undo step unless told not to (comment typing records one on close). */
  update(id: string, patch: Partial<Annotation>, recordUndo = true): Annotation | null {
    const store = this.store;
    const before = store?.get(id);
    if (!store || !before) return null;
    const after = store.put({ ...before, ...patch, id });
    if (recordUndo) this.record([{ before, after }]);
    return after;
  }

  delete(id: string): void {
    const before = this.store?.get(id);
    if (!this.store || !before) return;
    this.store.remove(id);
    this.record([{ before, after: null }]);
  }

  recordChange(before: Annotation, after: Annotation): void {
    this.record([{ before, after }]);
  }

  /** One undo step in the view's history (shared with ink). */
  private record(changes: Change<Annotation>[]): void {
    this.view.edits.record(this.undoTarget, changes);
  }

  /** Wikilink (or markdown link, per the vault setting) that opens the PDF at this annotation. */
  linkTo(a: Annotation): string {
    const file = this.view.file;
    if (!file) return "";
    return this.plugin.app.fileManager.generateMarkdownLink(file, "", `#page=${a.page}&ann=${a.id}`, `p.${a.page}`);
  }

  setNoteTool(on: boolean): void {
    if (on && this.view.inkTools?.tool) this.view.inkTools.setTool(null);
    this.noteTool = on;
    this.view.container.toggleClass("pp-tool-note", on);
    this.view.toolbar.updateNoteTool(on);
  }

  /** Open the editor under an annotation's last rect. */
  showEditorFor(a: Annotation, opts: { focus?: boolean } = {}): void {
    const els = Array.from(this.pageView(a.page)?.div?.querySelectorAll<HTMLElement>(`[data-ann-id="${a.id}"]`) ?? []);
    const r = els.at(-1)?.getBoundingClientRect();
    if (r) this.editor.show(a, { x: r.left + r.width / 2, y: r.bottom }, opts);
  }

  private apply(action: StoreAction<Annotation>): void {
    if (!this.store) return;
    if ("put" in action) this.store.put(action.put);
    else this.store.remove(action.remove);
  }

  /** A plain click on a page: place a note (note tool) or open the annotation under the pointer. */
  private onClick(e: MouseEvent): void {
    if (this.view.inkTools?.tool) return; // ink tools own the pointer
    const target = e.target as Element | null;
    if (!target || target.closest("a, .pp-annot-note, .pp-selection-bar, .pp-annot-editor")) return;
    if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) return;
    if (currentRange(this.view)) return;
    const page = Number(target.closest<HTMLElement>(".page")?.dataset.pageNumber);
    const pv = page ? this.pageView(page) : undefined;
    if (!this.store || !pv?.div || !pv.viewport) return;
    const box = annotationLayer(pv.div).getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;
    const [x, y] = pdfPointFromFraction((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, pv.viewport);
    if (this.noteTool) {
      this.placeNote(page, x, y, e);
      return;
    }
    const hit = hitTest(
      [x, y],
      this.all().filter((a) => a.page === page),
    );
    if (hit) this.editor.show(hit, { x: e.clientX, y: e.clientY });
  }

  private placeNote(page: number, x: number, y: number, e: MouseEvent): void {
    const store = this.store;
    if (!store) return;
    const size = 8;
    const round = (v: number): number => Math.round(v * 100) / 100;
    const note = store.put({
      id: newId(),
      ts: 0,
      kind: "note",
      page,
      rects: [[round(x - size), round(y - size), round(x + size), round(y + size)]],
      color: this.plugin.settings.palette[0]?.color ?? "#ffd400",
      created: Date.now(),
      author: this.plugin.deviceId,
    });
    this.record([{ before: null, after: note }]);
    this.setNoteTool(false);
    this.onCreated?.([note], { comment: false });
    this.editor.show(note, { x: e.clientX, y: e.clientY }, { focus: true });
  }

  /** The paper key: the note's, else from the paper's ids, else from the file name (made unique if taken). */
  private async keyFor(doc: PDFDocumentProxy, file: TFile): Promise<string> {
    const app = this.plugin.app;
    const linked = findNoteForPdf(app, file)?.key;
    if (linked) return linked;
    const ids = await identifyDocument(doc, file.name);
    const key = paperKeyFor(ids, file.name);
    if (ids) return key;
    const claimed = findPaperNote(app, key);
    return fallbackKey(key, file.path, claimed ? notePdfPath(app, claimed) : null);
  }

  /** Load the annotations of a newly opened document. */
  async open(doc: PDFDocumentProxy, file: TFile): Promise<void> {
    await this.close();
    const token = ++this.token;
    const key = await this.keyFor(doc, file);
    if (token !== this.token) return;
    const store = await this.plugin.stores.acquire("annotations", key, file.path);
    if (token !== this.token) {
      void this.plugin.stores.release("annotations", key);
      return;
    }
    this.doc = doc;
    this.store = store;
    this.paperKey = key;
    this.unsubscribe = store.onChange(() => this.redrawAll());
    this.redrawAll();
    if (this.pendingFocus) {
      const id = this.pendingFocus;
      this.pendingFocus = null;
      this.view.onDocumentReady(() => this.focus(id));
    }
  }

  /** Scroll an annotation into view (a third down the viewport) and flash it; waits for loading if needed. */
  focus(id: string): void {
    const a = this.store?.get(id);
    if (!this.store) {
      this.pendingFocus = id;
      return;
    }
    const pv = a ? this.pageView(a.page) : undefined;
    const rect = a?.rects[0];
    if (!a || !pv?.div || !pv.viewport || !rect) return;
    const f = fractionsFromPdfRect(rect, pv.viewport);
    this.view.container.scrollTop = pv.div.offsetTop + f.top * pv.div.offsetHeight - this.view.container.clientHeight / 3;
    this.flash = { id, until: Date.now() + 1500 };
    this.drawPage(a.page);
  }

  /** Create the paper note on first annotation if there isn't one. */
  private async ensureNote(): Promise<void> {
    const key = this.paperKey;
    const file = this.view.file;
    if (!key || !file || this.creatingNote || findPaperNote(this.plugin.app, key)) return;
    this.creatingNote = (async () => {
      let title = file.basename;
      try {
        const info = (await this.doc?.getMetadata())?.info as Record<string, unknown> | undefined;
        if (typeof info?.Title === "string" && info.Title.trim().length > 3) title = info.Title.trim();
      } catch {
        // keep the file name
      }
      const note = await ensurePaperNote(this.plugin.app, this.plugin.settings, key, file, title);
      new Notice(S.noteCreated(note.basename));
    })().catch((e) => console.error("Paper Plus: could not create the paper note", e));
    await this.creatingNote;
    this.creatingNote = null;
  }

  /** Save pending edits and forget the document. */
  async close(): Promise<void> {
    this.token++;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.selectionBar.hide();
    this.editor.hide();
    if (this.noteTool) this.setNoteTool(false);
    const key = this.paperKey;
    this.store = null;
    this.paperKey = null;
    this.doc = null;
    if (key) await this.plugin.stores.release("annotations", key);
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
    this.record(created.map((a) => ({ before: null, after: a })));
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
    const flash = this.flash;
    if (flash && Date.now() < flash.until) {
      pv.div.querySelectorAll(`[data-ann-id="${flash.id}"]`).forEach((el) => el.addClass("is-flash"));
    }
  }
}
