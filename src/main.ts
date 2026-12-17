import type { PDFDocumentLoadingTask } from "pdfjs-dist";
import { MarkdownView, Notice, Platform, Plugin, TFile } from "obsidian";
import { annotatedPath, isAnnotatedCopy } from "./export/name";
import { exportFailureMessage, exportOutcome } from "./export/outcome";
import { exportAnnotatedPdf } from "./export/pdf";
import { pdfForKey, pdfLink, registerAnnotationsBlock } from "./annotations/codeBlock";
import { PaperStores } from "./store/paperStores";
import { noticeError, paperName } from "./store/saveNotice";
import { obsidianVaultIO } from "./store/vaultIO";
import { imagePath } from "./annotations/areaImage";
import { AreaImageJobs } from "./annotations/areaImageJobs";
import { obsidianImageFiles } from "./annotations/imageFiles";
import type { Annotation } from "./annotations/model";
import { annotationsToMarkdown } from "./annotations/summary";
import { paperIds, paperNoteKey } from "./library/frontmatter";
import { ArxivClient } from "./library/arxiv";
import { ImportError, PaperImporter } from "./library/importer";
import { refForPaper, type ImportRef } from "./library/importInput";
import { ImportModal } from "./library/importModal";
import { linkFileName, resolveLink } from "./library/linkImport";
import { managedBlockState, replaceManagedBlock } from "./library/managed";
import { sanitizeTitle } from "./library/sanitize";
import { sameTitle } from "./library/titleMatch";
import { ensurePaperNote } from "./library/paperNote";
import { referenceLines, type PaperIds } from "./library/references";
import { buildPaperIndex } from "./library/vaultIndex";
import { fetchReferences, matchS2Title } from "./citations/s2";
import { identifyDocument, pdfTitles } from "./reader/identify";
import { ensureFolder, findNoteForPdf, freeNotePath } from "./library/paperNote";
import type { ImportResult } from "./library/importer";
import { retryWhileNull } from "./util/retry";
import { obsidianHttp } from "./net/http";
import { UnsupportedPaperView } from "./reader/UnsupportedView";
import { missingPdfjsFeatures, staleLeaves } from "./reader/viewHelpers";
import { PaperView, VIEW_TYPE } from "./reader/PaperView";
import { toolColor } from "./reader/tools";
import { getPdfjs, type PdfjsBundle } from "./reader/pdfjs";
import { pdfTasks } from "./reader/pdfTasks";
import { DataFolderHider, folderToHide } from "./store/fileListHiding";
import { installOpenRedirect, openWithDefaultViewer } from "./reader/redirect";
import { mergeSettings, type PageColor, type PaperPlusSettings } from "./settings";
import { PaperPlusSettingTab } from "./settingsTab";
import { getDeviceId, platformLabel } from "./store/device";
import { S } from "./strings";

export default class PaperPlusPlugin extends Plugin {
  declare settings: PaperPlusSettings;
  /** Development builds only: lets CLI checks load pdf.js without opening a view. */
  debugGetPdfjs?: () => PdfjsBundle;
  /** This device's id; names the annotation/ink files this device writes. */
  deviceId = "";
  /** Shared per-paper record stores (annotations, ink) used by PDF views and note blocks. */
  readonly stores = new PaperStores(this, obsidianVaultIO(this.app));
  /** Area images being written or trashed, one job at a time per image across every view (two panes share a paper's). */
  readonly areaImages = new AreaImageJobs(obsidianImageFiles(this.app));
  /** Network access for metadata lookups and downloads. */
  readonly http = obsidianHttp();
  /** arXiv API client shared by every import, so its 3-second spacing holds across them. */
  readonly arxiv = new ArxivClient(this.http);
  readonly importer = new PaperImporter(this);
  /** JS built-ins our pdf.js needs that this runtime lacks; non-empty disables the reader. */
  missingFeatures: string[] = [];
  /** Keeps the annotation data folder out of the file list (unless the setting shows it). */
  private dataHider: DataFolderHider | null = null;

  async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.deviceId = getDeviceId(this.app, platformLabel(Platform));
    this.addSettingTab(new PaperPlusSettingTab(this.app, this));
    this.dataHider = new DataFolderHider(this, () => folderToHide(this.settings));
    if (process.env.NODE_ENV !== "production") this.debugGetPdfjs = getPdfjs;

    this.missingFeatures = missingPdfjsFeatures(window);
    if (this.missingFeatures.length) console.warn("Paper+: reader disabled, this runtime lacks", this.missingFeatures);
    this.registerView(VIEW_TYPE, (leaf) => (this.missingFeatures.length ? new UnsupportedPaperView(leaf, this.missingFeatures) : new PaperView(leaf, this)));
    installOpenRedirect(this);
    // After the plugin is disabled and re-enabled, its tabs keep a placeholder view; rebuild them.
    this.app.workspace.onLayoutReady(() => {
      const isOurs = (view: unknown) => view instanceof PaperView || view instanceof UnsupportedPaperView;
      for (const leaf of staleLeaves(this.app.workspace.getLeavesOfType(VIEW_TYPE), isOurs)) {
        // Same-type setViewState only updates state, so go through "empty" to recreate the view.
        const state = leaf.getViewState();
        leaf
          .setViewState({ type: "empty" })
          .then(() => leaf.setViewState(state))
          .catch((e) => console.error("Paper+: could not rebuild a tab", e));
      }
    });

    registerAnnotationsBlock(this);
    this.stores.watchVault(this);
    this.registerDomEvent(activeDocument, "visibilitychange", () => {
      if (activeDocument.visibilityState === "hidden") this.saveEverything();
    });
    this.registerDomEvent(activeWindow, "pagehide", () => this.saveEverything());
    this.stores.onWriteError = (e, kind, key) => {
      console.error(`Paper+: could not save the ${kind} of ${key}`, e);
      new Notice(S.saveFailed(kind, paperName(key, this.stores.pdfPath(key)), noticeError(e)), 15000);
    };
    this.stores.onRecovered = (kind, key) => new Notice(S.saveRecovered(kind, paperName(key, this.stores.pdfPath(key))));
    // A view moved on while cutting an area's image (its pane closed, another PDF): a pane still showing the paper cuts it.
    this.areaImages.onDropped = (key, id) => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        if (leaf.view instanceof PaperView) leaf.view.annotations?.takeOverAreaImage(key, id);
      }
    };
    this.addCommand({
      id: "import-paper",
      name: S.commandImportPaper,
      callback: () => new ImportModal(this.app, (req, input) => void ("ref" in req ? this.importPaper(req.ref, input) : this.importLink(req.link))).open(),
    });
    this.addCommand({
      id: "create-paper-note",
      name: S.commandCreatePaperNote,
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(PaperView);
        if (!view?.file || !view.pdfDocument) return false;
        if (!checking) void this.createNoteForPdf(view);
        return true;
      },
    });
    this.addCommand({
      id: "export-annotated-pdf",
      name: S.commandExportAnnotatedPdf,
      checkCallback: (checking) => {
        const paper = this.exportTarget();
        if (!paper) return false;
        if (!checking) void this.exportAnnotated(paper);
        return true;
      },
    });
    this.addCommand({
      id: "refresh-references",
      name: S.commandRefreshReferences,
      checkCallback: (checking) => {
        const target = this.paperNoteTarget();
        if (!target) return false;
        if (!checking) void this.refreshReferences(target);
        return true;
      },
    });
    this.addCommand({
      id: "copy-annotations-markdown",
      name: S.commandCopyAnnotations,
      checkCallback: (checking) => {
        const target = this.annotationTarget();
        if (!target) return false;
        if (!checking) void this.copyAnnotations(target.key, target.sourcePath);
        return true;
      },
    });
    this.addCommand({
      id: "open-paper-note",
      name: S.commandOpenPaperNote,
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(PaperView);
        const key = view?.annotations?.paperKey;
        if (!view?.file || !key) return false;
        if (!checking) void this.openPaperNote(key, view.file);
        return true;
      },
    });
    const withEdits = (checking: boolean, redo: boolean): boolean => {
      const view = this.app.workspace.getActiveViewOfType(PaperView);
      if (!view || !(redo ? view.edits.canRedo() : view.edits.canUndo())) return false;
      if (!checking) {
        if (redo) view.edits.redo();
        else view.edits.undo();
      }
      return true;
    };
    this.addCommand({ id: "undo-annotation", name: S.commandUndo, checkCallback: (checking) => withEdits(checking, false) });
    this.addCommand({ id: "redo-annotation", name: S.commandRedo, checkCallback: (checking) => withEdits(checking, true) });
    this.addCommand({
      id: "highlight-selection",
      name: S.commandHighlight,
      checkCallback: (checking) => this.withSelection(checking, (view) => view.annotations?.createFromSelection("highlight", toolColor(this.settings, "highlight") ?? "#ffd400")),
    });
    this.addCommand({
      id: "underline-selection",
      name: S.commandUnderline,
      checkCallback: (checking) => this.withSelection(checking, (view) => view.annotations?.createFromSelection("underline", toolColor(this.settings, "underline") ?? "#ff6666")),
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file, _source, leaf) => {
        if (!(file instanceof TFile) || file.extension !== "pdf") return;
        const target = () => leaf ?? this.app.workspace.getLeaf(false);
        menu.addItem((item) =>
          item
            .setTitle(S.menuOpenInPaperPlus)
            .setIcon("book-open")
            .onClick(() => {
              void target().setViewState({ type: VIEW_TYPE, state: { file: file.path }, active: true });
            }),
        );
        menu.addItem((item) =>
          item
            .setTitle(S.menuOpenInDefault)
            .setIcon("file-text")
            .onClick(() => {
              void openWithDefaultViewer(target(), file);
            }),
        );
        const paper = this.exportTarget(file);
        if (paper)
          menu.addItem((item) =>
            item
              .setTitle(S.commandExportAnnotatedPdf)
              .setIcon("file-down")
              .onClick(() => void this.exportAnnotated(paper)),
          );
      }),
    );
  }

  onunload(): void {
    this.saveEverything();
    this.stores.dispose();
  }

  /**
   * Write everything now instead of after the typing and saving pauses: an open text box, a comment being typed, and
   * every paper's records. On iPad this runs when Obsidian goes to the background, where iOS may end it.
   */
  private saveEverything(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (!(leaf.view instanceof PaperView)) continue;
      leaf.view.annotations?.textBoxes.finish();
      leaf.view.annotations?.editor.saveNow();
    }
    void this.stores.flushAll();
  }

  /** The paper whose annotations a command should use: the active PDF, or the active paper note. */
  private annotationTarget(): { key: string; sourcePath: string } | null {
    const view = this.app.workspace.getActiveViewOfType(PaperView);
    // Links are made relative to the vault root: relative to the PDF itself they would collapse to "#page=…".
    if (view?.annotations?.paperKey && view.file) return { key: view.annotations.paperKey, sourcePath: "" };
    const note = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
    const key = note ? paperNoteKey(this.app.metadataCache.getFileCache(note)?.frontmatter) : null;
    return note && key ? { key, sourcePath: note.path } : null;
  }

  private async copyAnnotations(key: string, sourcePath: string): Promise<void> {
    const markdown = (records: Annotation[]): string => {
      const pdf = pdfForKey(this, key, sourcePath);
      return annotationsToMarkdown(records, { link: (a) => pdfLink(this, pdf, sourcePath, a), image: (a) => imagePath(this.settings.dataFolder, key, a.id) });
    };
    const copy = async (md: string): Promise<void> => {
      try {
        await navigator.clipboard.writeText(md);
        new Notice(md ? S.annotationsCopied : S.blockNoAnnotations);
      } catch (e) {
        console.error("Paper+: could not copy annotations", e);
        new Notice(S.copyFailed);
      }
    };
    // A paper that's open is copied within the tap: iPad refuses the clipboard after a wait.
    const open = this.stores.open("annotations", key);
    if (open) return copy(markdown(open.all()));
    const store = await this.stores.acquire("annotations", key);
    try {
      await copy(markdown(store.all()));
    } finally {
      await this.stores.release("annotations", key);
    }
  }

  /** The Semantic Scholar key from secret storage, if one is configured. */
  s2ApiKey(): string | undefined {
    const name = this.settings.s2ApiKeySecret;
    return name ? (this.app.secretStorage.getSecret(name) ?? undefined) : undefined;
  }

  /** A paper's References block from Semantic Scholar (retried: its keyless pool is often busy). */
  async referenceBlock(ids: PaperIds): Promise<{ status: "ok"; lines: string; count: number } | { status: "no-ids" | "unavailable" | "none" }> {
    if (!ids.arxiv && !ids.doi) return { status: "no-ids" };
    const refs = await retryWhileNull(() => fetchReferences(this.http, ids, this.s2ApiKey()), [2000, 5000]);
    if (refs === null) return { status: "unavailable" };
    if (!refs.length) return { status: "none" };
    const lines = referenceLines(refs, buildPaperIndex(this.app));
    return { status: "ok", lines, count: lines.split("\n").length };
  }

  private importPaper(ref: ImportRef, input: string): Promise<void> {
    return this.runImport(S.importing(input), input, () => this.importer.import(ref, input));
  }

  /**
   * Import from any other link: a PDF, or a paper's page. The paper is found from the page's citation tags or the
   * PDF, and the PDF the link leads to is the one saved. A PDF nobody can identify is saved and opened, without a note.
   */
  private importLink(url: string): Promise<void> {
    return this.runImport(S.readingLink, url, async () => {
      const found = await resolveLink(url, {
        get: (u) => this.http.getBytes(u),
        identifyPdf: (bytes, name) => this.identifyPdfBytes(bytes, name),
        matchTitle: (title) => this.matchTitle(title),
      });
      if (found.kind === "failed") {
        throw new ImportError(found.reason === "openreview" ? S.linkOpenReview : found.reason === "no-paper" ? S.linkNoPaper : S.linkFailed(found.reason));
      }
      if (found.kind === "pdf-only") {
        await ensureFolder(this.app, this.settings.pdfFolder);
        const name = sanitizeTitle(found.title ?? linkFileName(found.pdf.url).replace(/\.pdf$/i, ""));
        const file = await this.app.vault.createBinary(freeNotePath(this.app, this.settings.pdfFolder, name, "pdf"), found.pdf.bytes);
        await this.app.workspace.getLeaf("tab").openFile(file);
        throw new ImportError(S.linkPdfOnly(file.path));
      }
      return this.importer.import(found.ref, found.title ?? url, found.pdf ? { pdfSource: found.pdf } : {});
    });
  }

  /** The paper Semantic Scholar has under this title. It always answers with its closest paper, and PDF titles are often junk ("Microsoft Word - …"), so only an exact match counts. */
  private async matchTitle(title: string): Promise<ImportRef | null> {
    // A busy lookup (undefined) is retried; "no match" (null) is an answer.
    const found = await retryWhileNull(async () => {
      const best = await matchS2Title(this.http, title, this.s2ApiKey());
      return best === undefined ? null : { best };
    }, [1500, 4000]);
    const best = found?.best;
    return best && sameTitle(best.title, title) ? refForPaper(best) : null;
  }

  /** The arXiv id or DOI printed in a downloaded PDF, and guesses at its title. */
  private async identifyPdfBytes(bytes: ArrayBuffer, fileName: string): Promise<{ arxiv?: string; doi?: string; titles?: string[] }> {
    if (this.missingFeatures.length) return {};
    // pdf.js takes over the buffer it is given, so it gets a copy: the bytes are saved to the vault afterwards.
    let task: PDFDocumentLoadingTask | null = null;
    try {
      task = await pdfTasks.open(() => getPdfjs().lib.getDocument({ data: new Uint8Array(bytes.slice(0)), enableHWA: false }));
      const doc = await task.promise;
      return { ...((await identifyDocument(doc, fileName)) ?? {}), titles: await pdfTitles(doc) };
    } catch {
      return {};
    } finally {
      // Not awaited (a close that hangs mustn't hang the import): a view opening the imported PDF next waits for it.
      if (task) void pdfTasks.destroy(task);
    }
  }

  /** Identify the open PDF (ids in the file, else its title on Semantic Scholar) and import it onto that PDF. */
  private createNoteForPdf(view: PaperView): Promise<void> {
    const pdf = view.file;
    const doc = view.pdfDocument;
    if (!pdf || !doc) return Promise.resolve();
    return this.runImport(S.identifying, pdf.basename, async () => {
      const ids = await identifyDocument(doc, pdf.name);
      let ref: ImportRef | null = ids?.arxiv ? { arxiv: ids.arxiv } : ids?.doi ? { doi: ids.doi } : null;
      for (const title of ref ? [] : await pdfTitles(doc)) {
        ref = await this.matchTitle(title);
        if (ref) break;
      }
      if (!ref) throw new ImportError(S.createNoteNoMatch);
      const key = findNoteForPdf(this.app, pdf)?.key ?? view.annotations?.paperKey ?? undefined;
      return this.importer.import(ref, pdf.basename, { pdf, ...(key ? { key } : {}) });
    });
  }

  private async runImport(start: string, label: string, run: () => Promise<ImportResult>): Promise<void> {
    const input = label;
    const notice = new Notice(start, 0);
    const finish = (message: string, ms: number): void => {
      notice.setMessage(message);
      window.setTimeout(() => notice.hide(), ms);
    };
    try {
      const result = await run();
      const message = [S.imported(result.meta.title, result.created), result.pdfProblem, result.referencesLater ? S.importReferencesLater : undefined];
      const problems = !!result.pdfProblem || !!result.referencesLater;
      finish(message.filter(Boolean).join(" "), problems ? 15000 : 5000);
      await this.app.workspace.getLeaf("tab").openFile(result.note);
    } catch (e) {
      const message = e instanceof ImportError ? e.message : S.importFailed(input, e instanceof Error ? e.message : String(e));
      finish(message, 15000);
    }
  }

  /** The paper note a command works on: the active paper note, or the open PDF's note. */
  private paperNoteTarget(): { key: string; note: () => Promise<TFile> } | null {
    const file = this.app.workspace.getActiveFile();
    const key = file?.extension === "md" ? paperNoteKey(this.app.metadataCache.getFileCache(file)?.frontmatter) : null;
    if (file && key) return { key, note: () => Promise.resolve(file) };
    const view = this.app.workspace.getActiveViewOfType(PaperView);
    return view ? this.viewNoteTarget(view) : null;
  }

  /** The note of the paper open in this PDF view (created when first needed); null until the view knows its paper. */
  private viewNoteTarget(view: PaperView): { key: string; note: () => Promise<TFile> } | null {
    const viewKey = view.annotations?.paperKey;
    const pdf = view.file;
    if (!pdf || !viewKey) return null;
    return { key: viewKey, note: () => ensurePaperNote(this.app, this.settings, viewKey, pdf, pdf.basename) };
  }

  private async refreshReferences(target: { key: string; note: () => Promise<TFile> }): Promise<void> {
    const notice = new Notice(S.referencesLoading, 0);
    const finish = (message: string): void => {
      notice.setMessage(message);
      window.setTimeout(() => notice.hide(), 8000);
    };
    try {
      const note = await target.note();
      const ids = paperIds(this.app.metadataCache.getFileCache(note)?.frontmatter ?? { "pp-key": target.key });
      const block = await this.referenceBlock(ids);
      if (block.status !== "ok") {
        finish(block.status === "no-ids" ? S.referencesNoIds : block.status === "none" ? S.referencesNone : S.referencesUnavailable);
        return;
      }
      let wrote = false;
      await this.app.vault.process(note, (text) => {
        if (managedBlockState(text, "references") === "broken") return text;
        wrote = true;
        return replaceManagedBlock(text, "references", block.lines, { heading: "References" });
      });
      finish(wrote ? S.referencesUpdated(block.count) : S.referencesBlockBroken);
    } catch (e) {
      finish(e instanceof Error ? e.message : String(e));
    }
  }

  /**
   * The paper an export works on: for a given PDF, its open view's paper or its paper note's; otherwise the active
   * PDF view's paper, or the active paper note's (with the PDF its note links to).
   */
  private exportTarget(file?: TFile): { key: string; pdf: TFile } | null {
    const paper = this.exportSource(file);
    // A copy already has the annotations built in; exporting it again would write them twice.
    return paper && !isAnnotatedCopy(paper.pdf.path) ? paper : null;
  }

  private exportSource(file?: TFile): { key: string; pdf: TFile } | null {
    if (file) {
      const view = this.app.workspace.getLeavesOfType(VIEW_TYPE).map((l) => l.view).find((v): v is PaperView => v instanceof PaperView && v.file === file);
      const key = view?.annotations?.paperKey ?? findNoteForPdf(this.app, file)?.key;
      return key ? { key, pdf: file } : null;
    }
    const view = this.app.workspace.getActiveViewOfType(PaperView);
    if (view?.file && view.annotations?.paperKey) return { key: view.annotations.paperKey, pdf: view.file };
    const note = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
    const key = note ? paperNoteKey(this.app.metadataCache.getFileCache(note)?.frontmatter) : null;
    const pdf = note && key ? pdfForKey(this, key, note.path) : null;
    return key && pdf ? { key, pdf } : null;
  }

  /** Write the paper's annotations and ink into `<pdf>.annotated.pdf`, replacing an earlier export. */
  async exportAnnotated({ key, pdf }: { key: string; pdf: TFile }): Promise<void> {
    const path = annotatedPath(pdf.path);
    let records;
    try {
      records = await this.exportRecords(key);
    } catch (e) {
      new Notice(exportFailureMessage(e, "data", path), 15000);
      return;
    }
    const { annotations, strokes } = records;
    if (annotations.length === 0 && strokes.length === 0) {
      new Notice(S.exportNothing);
      return;
    }
    const notice = new Notice(S.exporting(pdf.name), 0);
    const finish = (message: string, ms: number): void => {
      notice.setMessage(message);
      window.setTimeout(() => notice.hide(), ms);
    };
    let stage: "read" | "write" = "read";
    try {
      const result = await exportAnnotatedPdf(await this.app.vault.readBinary(pdf), annotations, strokes);
      const outcome = exportOutcome(result, path);
      if (!outcome.write) return finish(outcome.message, 15000);
      stage = "write";
      const bytes = result.bytes.buffer.slice(result.bytes.byteOffset, result.bytes.byteOffset + result.bytes.byteLength) as ArrayBuffer;
      const existing = this.app.vault.getFileByPath(path);
      if (existing) await this.app.vault.modifyBinary(existing, bytes);
      else await this.app.vault.createBinary(path, bytes);
      finish(outcome.message, 8000);
    } catch (e) {
      finish(exportFailureMessage(e, stage, path), 15000);
    }
  }

  /** The paper's live annotations and strokes; each store is released even when the other fails to load. */
  private async exportRecords(key: string) {
    const annotationStore = await this.stores.acquire("annotations", key);
    try {
      const inkStore = await this.stores.acquire("ink", key);
      try {
        return { annotations: annotationStore.all(), strokes: inkStore.all() };
      } finally {
        await this.stores.release("ink", key);
      }
    } finally {
      await this.stores.release("annotations", key);
    }
  }


  private async openPaperNote(key: string, pdf: TFile): Promise<void> {
    const note = await ensurePaperNote(this.app, this.settings, key, pdf, pdf.basename);
    await this.app.workspace.getLeaf("tab").openFile(note);
  }

  /** checkCallback helper: available when the active Paper+ view has a text selection. */
  private withSelection(checking: boolean, run: (view: PaperView) => void): boolean {
    const view = this.app.workspace.getActiveViewOfType(PaperView);
    if (!view?.annotations?.hasSelection()) return false;
    if (!checking) run(view);
    return true;
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.dataHider?.refresh(); // the data folder, or whether it shows, may have changed
  }

  /** Choose the page color for every paper (the toolbar's menu; settings go through the tab). */
  async setPageColor(color: PageColor): Promise<void> {
    this.settings.pageColor = color;
    await this.saveSettings();
    this.refreshPageColors();
  }

  /**
   * data.json changed on disk outside Obsidian: another device's settings arrived by sync. Use them, so this device's
   * next save doesn't put its old settings back over them.
   */
  async onExternalSettingsChange(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.dataHider?.refresh();
    this.refreshPageColors();
    this.paletteChanged();
  }

  /** A palette color or name changed: open toolbars show it. */
  paletteChanged(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.toolbar.updateTool();
    }
  }

  /** Re-render open papers after a colour setting changes. */
  refreshPageColors(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.dark.refresh();
    }
  }

  /** Drop cached citation lookups (e.g. after the API key changes). */
  resetCitations(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.citations?.reset(leaf.view.pdfDocument);
    }
  }
}
