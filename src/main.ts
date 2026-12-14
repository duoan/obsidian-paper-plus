import Anthropic from "@anthropic-ai/sdk";
import { claudeClient } from "./ai/client";
import { MarkdownView, Notice, Platform, Plugin, requestUrl, TFile } from "obsidian";
import { requestUrlFetch } from "./ai/fetch";
import { annotatedPath, isAnnotatedCopy } from "./export/name";
import { exportFailureMessage, exportOutcome } from "./export/outcome";
import { exportAnnotatedPdf } from "./export/pdf";
import { canonicalKeywords, mergeKeywordLinks, summarizePaper, SummaryError, summaryMarkdown, type SummaryFailure } from "./ai/summary";
import { AGENT_LABELS, type AgentId } from "./ai/agentIds";
import { summarizeWithAgent } from "./ai/agentRun";
import { AgentsLink } from "./ai/bridge";
import { agentsNoticeDue, chooseSummaryBackend, type SummaryBackend } from "./ai/route";
import { extractPaperText } from "./ai/paperText";
import { SummaryRuns } from "./ai/summaryRuns";
import { pdfForKey, pdfLink, registerAnnotationsBlock } from "./annotations/codeBlock";
import { PaperStores } from "./store/paperStores";
import { obsidianVaultIO } from "./store/vaultIO";
import { annotationsToMarkdown } from "./annotations/summary";
import { paperIds, paperNoteKey, wikilinkTarget } from "./library/frontmatter";
import { ArxivClient } from "./library/arxiv";
import { ImportError, PaperImporter } from "./library/importer";
import { refForPaper, type ImportRef } from "./library/importInput";
import { ImportModal } from "./library/importModal";
import { linkFileName, resolveLink } from "./library/linkImport";
import { conceptNames, conceptNote } from "./library/concepts";
import { managedBlockState, replaceManagedBlock } from "./library/managed";
import { summaryPending } from "./library/noteTemplate";
import { cleanName, sanitizeTitle } from "./library/sanitize";
import { sameTitle } from "./library/titleMatch";
import { ensurePaperNote } from "./library/paperNote";
import { referenceLines, type PaperIds } from "./library/references";
import { buildPaperIndex } from "./library/vaultIndex";
import { fetchReferences, matchS2Title } from "./citations/s2";
import { identifyDocument, pdfTitles } from "./reader/identify";
import { ensureFolder, findNoteForPdf, freeNotePath, notePdfPath } from "./library/paperNote";
import type { ImportResult } from "./library/importer";
import { retryWhileNull } from "./util/retry";
import { obsidianHttp } from "./net/http";
import { UnsupportedPaperView } from "./reader/UnsupportedView";
import { missingPdfjsFeatures, staleLeaves } from "./reader/viewHelpers";
import { PaperView, VIEW_TYPE } from "./reader/PaperView";
import { getPdfjs, type PdfjsBundle } from "./reader/pdfjs";
import { DataFolderHider, folderToHide } from "./store/fileListHiding";
import { installOpenRedirect, openWithDefaultViewer } from "./reader/redirect";
import { mergeSettings, type PaperPlusSettings } from "./settings";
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
  /** Network access for metadata lookups and downloads. */
  readonly http = obsidianHttp();
  /** arXiv API client shared by every import, so its 3-second spacing holds across them. */
  readonly arxiv = new ArxivClient(this.http);
  readonly importer = new PaperImporter(this);
  /** JS built-ins our pdf.js needs that this runtime lacks; non-empty disables the reader. */
  missingFeatures: string[] = [];
  /** Papers whose summary is being written (one run each); their PDF toolbars show it. */
  readonly summaryRuns = new SummaryRuns(() => this.refreshSummaryButtons());
  /** Keeps the annotation data folder out of the file list (unless the setting shows it). */
  private dataHider: DataFolderHider | null = null;
  /** Paper+ Agents (a desktop plugin that runs Claude Code, Codex and Antigravity), when it's there. */
  agents: AgentsLink | null = null;
  private settingTab!: PaperPlusSettingTab;

  async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.deviceId = getDeviceId(this.app, platformLabel(Platform));
    this.settingTab = new PaperPlusSettingTab(this.app, this);
    // Before the tab is added (which reads the agents' state); a change while the link is being made is already in it.
    this.agents = new AgentsLink(this.app.workspace, (ref) => this.registerEvent(ref), () => {
      if (this.agents) this.settingTab.refreshAgents();
    });
    this.addSettingTab(this.settingTab);
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.noticeAgentsMoved(), AGENTS_NOTICE_DELAY_MS));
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
    this.stores.onWriteError = (e, kind, key) =>
      new Notice(S.saveFailed(kind === "ink" ? "ink" : "annotations", key, e instanceof Error ? e.message : String(e)), 15000);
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
      id: "generate-summary",
      name: S.commandGenerateSummary,
      checkCallback: (checking) => {
        const target = this.paperNoteTarget();
        if (!target) return false;
        if (!checking) void this.summarize(target);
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
      id: "create-concept-notes",
      name: S.commandCreateConceptNotes,
      callback: () => void this.createConceptNotes(),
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
    this.addCommand({
      id: "highlight-selection",
      name: S.commandHighlight,
      checkCallback: (checking) => this.withSelection(checking, (view) => view.annotations?.createFromSelection("highlight", this.settings.palette[0]?.color ?? "#ffd400")),
    });
    this.addCommand({
      id: "underline-selection",
      name: S.commandUnderline,
      checkCallback: (checking) => this.withSelection(checking, (view) => view.annotations?.createFromSelection("underline", this.settings.palette[0]?.color ?? "#ffd400")),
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
    const store = await this.stores.acquire("annotations", key);
    try {
      const pdf = pdfForKey(this, key, sourcePath);
      const md = annotationsToMarkdown(store.all(), { link: (a) => pdfLink(this, pdf, sourcePath, a) });
      await navigator.clipboard.writeText(md);
      new Notice(md ? S.annotationsCopied : S.blockNoAnnotations);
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
    const task = getPdfjs().lib.getDocument({ data: new Uint8Array(bytes.slice(0)), enableHWA: false });
    try {
      const doc = await task.promise;
      return { ...((await identifyDocument(doc, fileName)) ?? {}), titles: await pdfTitles(doc) };
    } catch {
      return {};
    } finally {
      void task.destroy();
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
      if (this.settings.summarizeOnImport && result.pdf) {
        // Through summaryRuns, like the command and the toolbar button: one run per paper, shown on its toolbar.
        await this.summaryRuns.run(result.key, () => this.generateSummary(result.note, { onlyIfPending: true }));
      }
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
  viewNoteTarget(view: PaperView): { key: string; note: () => Promise<TFile> } | null {
    const viewKey = view.annotations?.paperKey;
    const pdf = view.file;
    if (!pdf || !viewKey) return null;
    return { key: viewKey, note: () => ensurePaperNote(this.app, this.settings, viewKey, pdf, pdf.basename) };
  }

  /** Generate summary for the command's or a PDF toolbar's paper; does nothing while that paper's summary is running. */
  summarize(target: { key: string; note: () => Promise<TFile> }): Promise<boolean> {
    return this.summaryRuns.run(target.key, () => target.note().then((note) => this.generateSummary(note)));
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

  /** Concept names already in the vault: notes in the concepts folder and paper notes' keyword links. */
  knownConcepts(): string[] {
    const names = new Set<string>();
    const folder = `${this.settings.conceptsFolder}/`;
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (file.path.startsWith(folder)) names.add(file.basename);
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (!paperNoteKey(fm) || !Array.isArray(fm?.keywords)) continue;
      for (const k of fm.keywords as unknown[]) {
        const target = wikilinkTarget(k) ?? (typeof k === "string" ? k.trim() : null);
        if (target) names.add(target);
      }
    }
    return [...names];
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

  /** A note in the concepts folder for every keyword link that doesn't resolve yet; never overwrites. */
  private async createConceptNotes(): Promise<void> {
    const fms = this.app.vault.getMarkdownFiles().map((f) => this.app.metadataCache.getFileCache(f)?.frontmatter);
    let created = 0;
    try {
      for (const name of conceptNames(fms)) {
        // Only names that are already safe file names; the link must resolve to the new note as written.
        if (cleanName(name) !== name || this.app.metadataCache.getFirstLinkpathDest(name, "")) continue;
        const path = `${this.settings.conceptsFolder}/${name}.md`;
        if (this.app.vault.getAbstractFileByPath(path)) continue;
        await ensureFolder(this.app, this.settings.conceptsFolder);
        await this.app.vault.create(path, conceptNote());
        created++;
      }
      new Notice(S.conceptsCreated(created, this.settings.conceptsFolder));
    } catch (e) {
      new Notice(e instanceof Error ? e.message : String(e), 10000);
    }
  }

  /**
   * Write Claude's English summary into the note's AI Summary block and its keywords into frontmatter.
   * `onlyIfPending` (summarize on import) skips notes that already have a summary, so a re-import doesn't pay again.
   */
  async generateSummary(note: TFile, opts: { onlyIfPending?: boolean } = {}): Promise<void> {
    const text = await this.app.vault.read(note);
    if (opts.onlyIfPending && !summaryPending(text) && managedBlockState(text, "summary") !== "broken") return;
    if (managedBlockState(text, "summary") === "broken") {
      new Notice(S.summaryBlockBroken, 15000);
      return;
    }
    const secret = this.settings.claudeApiKeySecret;
    const apiKey = secret ? this.app.secretStorage.getSecret(secret) : null;
    const mobile = !Platform.isDesktopApp;
    const backend = chooseSummaryBackend(this.settings.summaryBackend, {
      agents: this.agents?.state ?? "missing",
      found: this.settings.summaryBackend === "api" || mobile ? {} : this.findAgents(),
      apiKey: !!apiKey,
      mobile,
    });
    if (backend.kind === "missing") {
      new Notice(missingBackendText(backend), 10000);
      return;
    }
    const bridge = this.agents?.bridge ?? null;
    const agent = backend.kind === "agent" ? (bridge?.agents.find((a) => a.id === backend.agent) ?? null) : null;
    if (backend.kind === "agent" && !(bridge && agent)) {
      new Notice(S.summaryAgentMissing(AGENT_LABELS[backend.agent].name), 10000);
      return;
    }
    const pdfPath = notePdfPath(this.app, note);
    const pdf = pdfPath ? this.app.vault.getFileByPath(pdfPath) : null;
    if (!pdf) {
      new Notice(S.summaryNoPdf, 10000);
      return;
    }
    const via = agent?.name ?? (backend.kind === "api" && backend.instead ? S.viaApiInstead(AGENT_LABELS[backend.instead].name) : "Claude");
    const notice = new Notice(S.summarizing(note.basename, via), 0);
    const finish = (message: string, ms: number): void => {
      notice.setMessage(message);
      window.setTimeout(() => notice.hide(), ms);
    };
    try {
      const open = this.app.workspace.getLeavesOfType(VIEW_TYPE).map((l) => l.view).find((v): v is PaperView => v instanceof PaperView && v.file === pdf);
      const pages = open?.pdfDocument?.numPages;
      const known = this.knownConcepts();
      const bytes = await this.app.vault.readBinary(pdf);
      const summary =
        backend.kind === "agent" && agent && bridge
          ? await summarizeWithAgent(bridge, agent, backend.path, { pdf: bytes, ...(pages ? { pages } : {}), text: () => this.pdfText(bytes, open) }, {
              model: agent.id === "claude-code" ? this.settings.claudeModel : this.settings.agentModels[agent.id],
              knownConcepts: known,
            })
          : await summarizePaper(claudeClient(apiKey ?? "", requestUrlFetch(requestUrl)), bytes, {
              model: this.settings.claudeModel,
              knownConcepts: known,
              ...(pages ? { pages } : {}),
            });
      const keywords = canonicalKeywords(summary.keywords, known);
      // The block first: if its markers broke while Claude was working, nothing is written, keywords included.
      let wrote = false;
      await this.app.vault.process(note, (current) => {
        if (managedBlockState(current, "summary") === "broken") return current;
        wrote = true;
        return replaceManagedBlock(current, "summary", summaryMarkdown(summary, keywords), { heading: "AI Summary" });
      });
      if (!wrote) {
        finish(S.summaryBlockBroken, 20000);
        return;
      }
      await this.app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
        fm.keywords = mergeKeywordLinks(fm.keywords, keywords);
      });
      finish(S.summaryDone(note.basename, keywords.length), 6000);
    } catch (e) {
      finish(S.summaryFailed(summaryErrorText(e, agent?.name ?? "Claude")), 15000);
    }
  }

  /** An agent's program on this computer, found by Paper+ Agents (its settings path, else the usual places); null without it. */
  findAgent(id: AgentId): string | null {
    const bridge = this.agents?.bridge;
    return bridge?.agents.some((a) => a.id === id) ? bridge.find(id, this.settings.agentPaths[id]) : null;
  }

  private findAgents(): Partial<Record<AgentId, string>> {
    const found: Partial<Record<AgentId, string>> = {};
    for (const agent of this.agents?.bridge?.agents ?? []) {
      const path = this.findAgent(agent.id);
      if (path) found[agent.id] = path;
    }
    return found;
  }

  /**
   * Once per device, after updating: Paper+ no longer runs local agents itself. Shown on desktop when Paper+ Agents
   * isn't there and summaries may have used an agent (a chosen one, or "auto", the default).
   */
  private noticeAgentsMoved(): void {
    const shown = this.app.loadLocalStorage(AGENTS_NOTICE_KEY) === "1";
    if (!agentsNoticeDue({ mobile: !Platform.isDesktopApp, agents: this.agents?.state ?? "missing", setting: this.settings.summaryBackend, shown })) return;
    this.app.saveLocalStorage(AGENTS_NOTICE_KEY, "1");
    new Notice(S.agentsMoved, 0);
  }

  /** The PDF's text for agents that read text: from the open reader's document, else a copy loaded just for this. */
  private async pdfText(bytes: ArrayBuffer, open: PaperView | undefined): Promise<string> {
    const shown = open?.pdfDocument;
    if (shown) return extractPaperText(shown);
    const task = getPdfjs().lib.getDocument({ data: new Uint8Array(bytes.slice(0)), enableHWA: false });
    try {
      return await extractPaperText(await task.promise);
    } finally {
      void task.destroy();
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

  /** Re-render open papers after a colour setting changes. */
  refreshDarkMode(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.dark.refresh();
    }
  }

  /** Show on each open PDF's toolbar whether its paper's summary is running. */
  private refreshSummaryButtons(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.toolbar.updateSummaryButton();
    }
  }

  /** Drop cached citation lookups (e.g. after the API key changes). */
  resetCitations(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.citations?.reset(leaf.view.pdfDocument);
    }
  }
}

const SUMMARY_FAILURES: Record<SummaryFailure, string> = {
  refusal: S.summaryRefusal,
  max_tokens: S.summaryMaxTokens,
  unparsable: S.summaryUnparsable,
  "too-large": S.summaryTooLarge,
  agent: S.summaryAgentSaid("The agent", "it stopped without an answer."),
  "agent-start": S.summaryAgentSaid("The agent", "it didn't start."),
  timeout: S.summaryTimeout("The agent"),
  "no-text": S.summaryNoText("this agent"),
};

/** A summary failure in words. API errors never carry the key; only their status and message are shown. */
/** Remembered per device (local storage): the notice about Paper+ Agents was shown. */
const AGENTS_NOTICE_KEY = "paper-plus-agents-notice-shown";
/** Paper+ Agents may load after Paper+; give it a moment to announce itself before the notice. */
const AGENTS_NOTICE_DELAY_MS = 2000;

/** Why a summary can't start, and what to do. */
function missingBackendText(backend: Extract<SummaryBackend, { kind: "missing" }>): string {
  if (backend.what === "key") return S.summaryNoKey;
  if (backend.what === "either") return S.summaryNoBackend;
  if (backend.what === "outdated") return S.summaryAddOnOutdated;
  if (backend.what === "add-on") return backend.agent ? S.summaryNeedsAddOn(AGENT_LABELS[backend.agent].name) : S.summaryNeedsKeyOrAddOn;
  return S.summaryAgentMissing(AGENT_LABELS[backend.what].name);
}

function summaryErrorText(e: unknown, via: string): string {
  if (e instanceof SummaryError) {
    if (e.reason === "agent" && e.detail) return S.summaryAgentSaid(via, e.detail);
    if (e.reason === "agent-start" && e.detail) return e.detail;
    if (e.reason === "timeout") return S.summaryTimeout(via);
    if (e.reason === "no-text") return S.summaryNoText(via);
    return SUMMARY_FAILURES[e.reason];
  }
  if (e instanceof Anthropic.AuthenticationError) return S.summaryBadKey;
  if (e instanceof Anthropic.RateLimitError) return S.summaryRateLimited;
  if (e instanceof Anthropic.APIError) return `Claude API error${e.status ? ` ${e.status}` : ""}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}
