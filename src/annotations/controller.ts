import { Notice, TFile } from "obsidian";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type PaperPlusPlugin from "../main";
import { ensurePaperNote, findNoteForPdf, findPaperNote, notePdfPath } from "../library/paperNote";
import { identifyDocument } from "../reader/identify";
import type { PaperView } from "../reader/PaperView";
import { isDrawTool, toolColor } from "../reader/tools";
import { newId } from "../store/log";
import { fallbackKey, paperKeyFor } from "../store/paperKey";
import type { RecordStore } from "../store/recordStore";
import { S } from "../strings";
import { imagePath, renderAreaPng } from "./areaImage";
import { AreaTool } from "./areaTool";
import { AnnotationEditor } from "./editor";
import { fractionsFromPdfRect, hitTest, pdfPointFromFraction, type Viewport } from "./geometry";
import { annotationLayer, drawAnnotations } from "./layer";
import type { Annotation, AnnotationKind, PdfRect } from "./model";
import { AnnotationMover } from "./mover";
import { PathQueue } from "./pathQueue";
import { currentRange, selectionByPage, SelectionBar } from "./selection";
import { TextBoxEditor } from "./textBox";
import { TextTool } from "./textTool";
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
  readonly textBoxes: TextBoxEditor;
  private readonly mover: AnnotationMover;
  /** Applies undo/redo steps from the view's edit history to this paper's annotations. */
  private readonly undoTarget: UndoTarget = { apply: (action) => this.apply(action as StoreAction<Annotation>) };
  private token = 0;
  /** Where the pointer went down, and whether an editor was open then (a click that closes it places nothing). */
  private down: { x: number; y: number; editorOpen: boolean } | null = null;
  private doc: PDFDocumentProxy | null = null;
  private pendingFocus: string | null = null;
  private flash: { id: string; until: number } | null = null;
  private creatingNote: Promise<unknown> | null = null;
  private unsubscribe: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  /** Area images being written, by path: each write waits for the one before. */
  private readonly imageQueue = new PathQueue();
  /** The selected area (opened by a click): it shows corner handles and can be dragged. */
  private selected: string | null = null;
  /** Hooks for later features (editor, notes) to react to created annotations. */
  onCreated: ((created: Annotation[], opts: { comment: boolean }) => void) | null = null;
  onNoteClick: ((a: Annotation, el: HTMLElement, e: MouseEvent) => void) | null = null;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
  ) {
    const onRendered = (e: { pageNumber: number }): void => this.drawPage(e.pageNumber);
    view.eventBus.on("pagerendered", onRendered);
    view.register(() => view.eventBus.off("pagerendered", onRendered));
    this.selectionBar = new SelectionBar(view, plugin, {
      create: (kind, color, opts) => this.createFromSelection(kind, color, opts),
    });
    new TextTool(view, plugin, (kind, color) => this.createFromSelection(kind, color));
    this.mover = new AnnotationMover(view, this);
    new AreaTool(
      view,
      (page) => this.pageView(page)?.viewport,
      (page, rect) => this.createArea(page, rect),
    );
    this.editor = new AnnotationEditor(view, plugin, this);
    this.textBoxes = new TextBoxEditor(view, plugin, this);
    this.onNoteClick = (a, el, e) => {
      if (!this.mover.justPressed(e)) this.openNote(a, el);
    };
    this.onCreated = (created, opts) => {
      const first = created[0];
      if (opts.comment && first) this.showEditorFor(first, { focus: true });
      void this.ensureNote();
    };
    view.registerDomEvent(view.container, "pointerdown", (e) => {
      this.down = { x: e.clientX, y: e.clientY, editorOpen: this.editor.isOpen() || this.textBoxes.closedBy(e) };
      // A press anywhere but the selected area lets go of it.
      const target = e.target as Element | null;
      if (this.selected && !target?.closest(`[data-ann-id="${this.selected}"], .pp-annot-editor`)) this.select(null);
    });
    view.registerDomEvent(activeDocument, "keydown", (e) => {
      if (e.key === "Escape" && this.selected) this.select(null);
    });
    view.register(view.tools.onChange((tool) => tool !== "area" && this.select(null)));
    view.registerDomEvent(view.container, "click", (e) => this.onClick(e));
  }

  /** An annotation open for editing was deleted (from the list, by undo, or on another device): its editor goes. */
  private dropGone(): void {
    const store = this.store;
    if (!store) return;
    const box = this.textBoxes.editingId();
    if (box && !store.get(box)) this.textBoxes.abandon();
    const shown = this.editor.showing();
    if (shown && !store.get(shown)) this.editor.dismiss();
  }

  /** Told when this paper's annotations change, load or go away. */
  onAnnotationsChanged(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private changed(): void {
    for (const cb of this.listeners) cb();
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
    void this.trashAreaImage(before);
  }

  /** An area's image file, if it's there. */
  areaImage(a: Annotation): TFile | null {
    if (a.kind !== "image" || !this.paperKey) return null;
    const file = this.plugin.app.vault.getAbstractFileByPath(imagePath(this.plugin.settings.dataFolder, this.paperKey, a.id));
    return file instanceof TFile ? file : null;
  }

  /** Write an area's PNG if it isn't there: made here, put back by undo, or lost. */
  ensureAreaImage(a: Annotation): Promise<void> {
    return this.writeAreaImage(a, false);
  }

  /**
   * Render an area's PNG from its current rect and save it: only if it's missing, or (`replace`, after a move or a
   * resize) over the old one. Writes and trashes of one image run one after another (imageQueue), each with the area
   * as it is by then.
   */
  private writeAreaImage(a: Annotation, replace: boolean): Promise<void> {
    const key = this.paperKey;
    if (a.kind !== "image" || !key) return Promise.resolve();
    const path = imagePath(this.plugin.settings.dataFolder, key, a.id);
    return this.imageQueue.run(path, () => this.saveAreaImage(key, a.id, path, replace));
  }

  private async saveAreaImage(key: string, id: string, path: string, replace: boolean): Promise<void> {
    const vault = this.plugin.app.vault;
    const a = this.paperKey === key ? this.store?.get(id) : undefined;
    const doc = this.doc;
    const rect = a?.rects[0];
    if (a?.kind !== "image" || !doc || !rect) return;
    const existing = vault.getAbstractFileByPath(path);
    if (existing && !replace) return;
    try {
      const png = await renderAreaPng(doc, a.page, rect);
      if (this.paperKey !== key) return;
      const file = vault.getAbstractFileByPath(path);
      if (file instanceof TFile) await vault.modifyBinary(file, png);
      else {
        const folder = path.slice(0, path.lastIndexOf("/"));
        if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder).catch(() => undefined);
        await vault.createBinary(path, png);
      }
      // The view moved to another paper while it saved: this paper's store isn't here to ask, so the image stays.
      if (this.paperKey !== key) return;
      // Deleted while it rendered: don't leave the image behind.
      const now = this.store?.get(id);
      if (now?.kind !== "image") await this.trashImageAt(path);
      else {
        this.editor.imageSaved(now);
        this.changed();
      }
    } catch (e) {
      console.error("Paper+: could not save an area's image", e);
      new Notice(S.areaImageFailed);
    }
  }

  /** A note or area dragged somewhere else (one undo step); an area's image is taken again from its new place. */
  moveTo(id: string, rect: PdfRect): void {
    const after = this.update(id, { rects: [rect] });
    if (after?.kind === "image") void this.writeAreaImage(after, true);
  }

  /** A tap on a note or area (AnnotationMover): open it, as a click would. */
  tap(id: string, at: { x: number; y: number }): void {
    const a = this.store?.get(id);
    if (!a) return;
    // A selected area takes every press inside it (to be dragged); a tap on a highlight or note in it opens that.
    if (a.kind === "image") {
      const point = this.pdfPointAt(a.page, at.x, at.y);
      const top = point ? hitTest(point, this.all().filter((o) => o.page === a.page)) : null;
      if (top && top.kind !== "image") return this.openTapped(top, at);
    }
    this.openTapped(a, at);
  }

  /** Open an annotation as a tap on it would: a note under its icon, a text box for editing, the rest in the editor. */
  private openTapped(a: Annotation, at: { x: number; y: number }): void {
    const el = this.pageView(a.page)?.div?.querySelector<HTMLElement>(`.pp-annot-layer [data-ann-id="${a.id}"]`);
    if (a.kind === "note" && el) this.openNote(a, el);
    else if (a.kind === "text") this.textBoxes.edit(a);
    else this.openEditor(a, at, {}, true);
  }

  /** A screen point as a point on a page, in PDF space; null if the page isn't drawn. */
  private pdfPointAt(page: number, clientX: number, clientY: number): [number, number] | null {
    const pv = this.pageView(page);
    if (!pv?.div || !pv.viewport) return null;
    const box = annotationLayer(pv.div).getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return null;
    return pdfPointFromFraction((clientX - box.left) / box.width, (clientY - box.top) / box.height, pv.viewport);
  }

  /** A note or area started moving: close its editor first, so a comment typed in it is its own undo step. */
  dragStarted(): void {
    this.editor.hide();
  }

  /** A note's editor, under its icon. */
  private openNote(a: Annotation, el: HTMLElement): void {
    const r = el.getBoundingClientRect();
    this.openEditor(a, { x: r.left + r.width / 2, y: r.bottom });
  }

  /** Select an area (or none): it gets corner handles and can be dragged. */
  private select(id: string | null): void {
    if (this.selected === id) return;
    const pages = [this.selected, id].map((x) => (x ? this.store?.get(x)?.page : undefined));
    this.selected = id;
    for (const page of new Set(pages)) if (page) this.drawPage(page);
  }

  /**
   * Open an annotation's editor. `select`: the user tapped or clicked it on the page, so an area becomes selected (and
   * draggable, even by a finger). A new area, or one opened from the list, isn't: the next finger on it scrolls.
   */
  private openEditor(a: Annotation, at: { x: number; y: number }, opts: { focus?: boolean } = {}, select = false): void {
    this.select(select && a.kind === "image" ? a.id : null);
    this.editor.show(a, at, opts);
  }

  /**
   * An area was deleted (or its making undone): its image goes to the trash, in turn with the image's writes, and not
   * if the area is back (undone again) by then.
   */
  private trashAreaImage(a: Annotation): Promise<void> {
    const key = this.paperKey;
    if (a.kind !== "image" || !key) return Promise.resolve();
    const path = imagePath(this.plugin.settings.dataFolder, key, a.id);
    return this.imageQueue.run(path, async () => {
      if (this.paperKey === key && this.store?.get(a.id)?.kind === "image") return;
      try {
        await this.trashImageAt(path);
      } catch (e) {
        console.error("Paper+: could not move an area's image to the trash", e);
      }
    });
  }

  private async trashImageAt(path: string): Promise<void> {
    const file = this.plugin.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await this.plugin.app.fileManager.trashFile(file);
  }

  private createArea(page: number, rect: PdfRect): void {
    const store = this.store;
    if (!store) return;
    const area = store.put({
      id: newId(),
      ts: 0,
      kind: "image",
      page,
      rects: [rect],
      color: toolColor(this.plugin.settings, "area") ?? "#2ea8e5",
      created: Date.now(),
      author: this.plugin.deviceId,
    });
    this.record([{ before: null, after: area }]);
    void this.ensureAreaImage(area);
    this.onCreated?.([area], { comment: true });
  }

  recordChange(before: Annotation, after: Annotation): void {
    this.record([{ before, after }]);
  }

  /** Save a text box's edit (or a new box) as one undo step. */
  commitTextBox(before: Annotation | null, after: Annotation): void {
    const store = this.store;
    if (!store) return;
    const saved = store.put(after);
    this.record([{ before, after: saved }]);
    if (!before) this.onCreated?.([saved], { comment: false });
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

  /** Open the editor under an annotation's last rect. */
  showEditorFor(a: Annotation, opts: { focus?: boolean } = {}): void {
    if (a.kind === "text") {
      this.textBoxes.edit(a);
      return;
    }
    const els = Array.from(this.pageView(a.page)?.div?.querySelectorAll<HTMLElement>(`[data-ann-id="${a.id}"]`) ?? []);
    const r = els.at(-1)?.getBoundingClientRect();
    if (r) this.openEditor(a, { x: r.left + r.width / 2, y: r.bottom }, opts);
  }

  private apply(action: StoreAction<Annotation>): void {
    const store = this.store;
    if (!store) return;
    if ("put" in action) {
      const before = store.get(action.put.id);
      const after = store.put(action.put);
      // Undoing or redoing a move takes the image again from where the area is now.
      const moved = !!before && JSON.stringify(before.rects) !== JSON.stringify(after.rects);
      void this.writeAreaImage(after, moved);
      return;
    }
    const before = store.get(action.remove);
    store.remove(action.remove);
    if (before) void this.trashAreaImage(before);
  }

  /** A plain click on a page: place a note (note tool) or open the annotation under the pointer. */
  private onClick(e: MouseEvent): void {
    if (this.mover.justPressed(e)) return;
    const tool = this.view.tools.active;
    if (isDrawTool(tool)) return; // drawing tools own the pointer
    const target = e.target as Element | null;
    if (!target || target.closest("a, .pp-annot-note, .pp-selection-bar, .pp-annot-editor, .pp-annot-text.is-editing")) return;
    if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) return;
    if (currentRange(this.view)) return;
    const page = Number(target.closest<HTMLElement>(".page")?.dataset.pageNumber);
    const pv = page ? this.pageView(page) : undefined;
    if (!this.store || !pv?.div || !pv.viewport) return;
    const box = annotationLayer(pv.div).getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;
    const [x, y] = pdfPointFromFraction((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, pv.viewport);
    if (tool === "note") {
      if (!this.down?.editorOpen) this.placeNote(page, x, y, e);
      return;
    }
    const onPage = this.all().filter((a) => a.page === page);
    if (tool === "text") {
      // Tap a box to edit it, elsewhere to write a new one; a tap that ended an edit only ends it.
      const box = hitTest([x, y], onPage.filter((a) => a.kind === "text"));
      if (box) this.textBoxes.edit(box);
      else if (!this.down?.editorOpen) this.textBoxes.place(page, x, y);
      return;
    }
    const hit = hitTest([x, y], onPage);
    if (hit?.kind === "text") this.textBoxes.edit(hit);
    else if (hit) this.openEditor(hit, { x: e.clientX, y: e.clientY }, {}, true);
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
      color: toolColor(this.plugin.settings, "note") ?? "#ffd400",
      created: Date.now(),
      author: this.plugin.deviceId,
    });
    this.record([{ before: null, after: note }]);
    this.onCreated?.([note], { comment: false });
    this.openEditor(note, { x: e.clientX, y: e.clientY }, { focus: true });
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
    this.unsubscribe = store.onChange(() => {
      this.dropGone();
      this.redrawAll();
      this.changed();
    });
    this.redrawAll();
    this.changed();
    // This device's areas whose images went missing get them back.
    for (const a of store.all()) if (a.kind === "image" && a.author === this.plugin.deviceId) void this.ensureAreaImage(a);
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
    })().catch((e) => console.error("Paper+: could not create the paper note", e));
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
    this.textBoxes.finish();
    const key = this.paperKey;
    this.store = null;
    this.paperKey = null;
    this.doc = null;
    this.changed();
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
    drawAnnotations(pv.div, pv.viewport, annotations, {
      onNote: (a, el, e) => this.onNoteClick?.(a, el, e),
      editing: this.textBoxes.editing(page),
      selected: this.selected,
    });
    const flash = this.flash;
    if (flash && Date.now() < flash.until) {
      pv.div.querySelectorAll(`[data-ann-id="${flash.id}"]`).forEach((el) => el.addClass("is-flash"));
    }
  }
}
