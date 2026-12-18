import { normalizePath, TFile } from "obsidian";
import { fetchS2Paper } from "../citations/s2";
import type PaperPlusPlugin from "../main";
import { paperKeyFor } from "../store/paperKey";
import { S } from "../strings";
import type { ImportRef } from "./importInput";
import { isPdf, lookupPaper, pdfDownloadUrl } from "./lookup";
import type { PaperMeta } from "./meta";
import { paperNote } from "./noteTemplate";
import { fetchOpenAlex } from "./openalex";
import { ensureFolder, findNoteForPdf, findPaperNote, freeNotePath, localDate, makePaperNote, notePdfPath, upgradePaperNote } from "./paperNote";
import { autoNamedPdf, pdfFileName, sanitizeTitle } from "./sanitize";
import { buildPaperIndex, relinkVault } from "./vaultIndex";

/** A PDF from the user's link: its address, and its bytes when they were already downloaded. */
export interface PdfSource {
  url: string;
  bytes?: ArrayBuffer;
}

export interface ImportResult {
  /** The paper's key (its note's pp-key). */
  key: string;
  note: TFile;
  pdf: TFile | null;
  created: boolean;
  meta: PaperMeta;
  /** Why there is no PDF, for the Notice. */
  pdfProblem?: string;
  /** The references couldn't be loaded (S2 busy or offline). */
  referencesLater?: boolean;
}

/** A failure the user can act on; its message is shown as is. */
export class ImportError extends Error {}

/** Imports a paper: metadata from S2/arXiv/OpenAlex, the PDF when one is free to download, and its note. */
export class PaperImporter {
  constructor(private readonly plugin: PaperPlusPlugin) {}

  /**
   * Import a paper. `use` imports it for a PDF already in the vault: that PDF is used (no download)
   * and its existing key kept, so its annotations stay attached. `use.pdfSource` is the PDF the user's
   * link pointed to: saved in place of the free copy Paper+ would look for.
   */
  async import(ref: ImportRef, label: string, use: { pdf?: TFile; key?: string; pdfSource?: PdfSource } = {}): Promise<ImportResult> {
    const { app, settings } = this.plugin;
    const apiKey = this.plugin.s2ApiKey();
    const meta = await lookupPaper(ref, {
      arxiv: (id) => this.plugin.arxiv.fetch(id),
      s2: (r) => fetchS2Paper(this.plugin.http, r, apiKey),
      openalex: (r) => fetchOpenAlex(this.plugin.http, r),
    });
    if (!meta) throw new ImportError(S.importNoMeta(label));
    const ids = { ...(meta.arxiv ? { arxiv: meta.arxiv } : {}), ...(meta.doi ? { doi: meta.doi } : {}) };
    // A note made earlier under another key (a DOI key when S2 was down, a file-name key) is the same paper
    // when it shares an arXiv id or DOI: reuse it and its key rather than making a second note.
    const known = use.key ? null : buildPaperIndex(app).entryFor(ids);
    const key = use.key ?? known?.key ?? paperKeyFor(meta, sanitizeTitle(meta.title));
    const existing = findPaperNote(app, key) ?? (known?.path ? app.vault.getFileByPath(known.path) : null);
    const { pdf: found, problem } = use.pdf ? { pdf: use.pdf, problem: undefined } : await this.ensurePdf(meta, key, existing, use.pdfSource);
    const pdf = found ? await this.nameByTitle(found, meta, key) : null;
    const refs = await this.plugin.referenceBlock(ids);
    const references = refs.status === "ok" ? refs.lines : undefined;
    const pdfPath = pdf?.path;
    const extra = { ...(problem ? { pdfProblem: problem } : {}), ...(refs.status === "unavailable" ? { referencesLater: true } : {}) };
    let note: TFile;
    let created = false;
    // No note when this import began: make it, unless a first mark made one meanwhile (filled in below, like any other).
    const outcome = existing
      ? { note: existing, made: false }
      : await makePaperNote(app, key, async () => {
          await ensureFolder(app, settings.notesFolder);
          const path = freeNotePath(app, settings.notesFolder, sanitizeTitle(meta.title));
          return app.vault.create(path, paperNote(meta, { key, date: localDate(), ...(pdfPath ? { pdfPath } : {}), ...(references === undefined ? {} : { references }) }));
        });
    if (outcome.made) {
      note = outcome.note;
      created = true;
    } else {
      note = await upgradePaperNote(app, outcome.note, meta, { ...(pdfPath ? { pdfPath } : {}), ...(references === undefined ? {} : { references }) });
      // A renamed PDF: Obsidian updates links only when the user's "update internal links" setting is on.
      const linked = notePdfPath(app, note);
      if (pdf && linked !== pdf.path && !(linked && app.vault.getFileByPath(linked))) {
        await app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
          fm.pdf = `[[${pdf.path}]]`;
        });
      }
    }
    await relinkVault(app, ids, note);
    return { key, note, pdf, created, meta, ...extra };
  }

  /**
   * The PDF the note already links to, else <pdfFolder>/<title>.pdf (or <key>.pdf, the name Paper+ used to
   * give), else the one from the user's link, else a free copy, downloaded. A PDF of that title that belongs to
   * another paper is left alone.
   */
  private async ensurePdf(meta: PaperMeta, key: string, note: TFile | null, source?: PdfSource): Promise<{ pdf: TFile | null; problem?: string }> {
    const { app, settings, http } = this.plugin;
    const linked = note ? notePdfPath(app, note) : null;
    const linkedFile = linked ? app.vault.getFileByPath(linked) : null;
    if (linkedFile) return { pdf: linkedFile };
    const name = pdfFileName(meta.title);
    for (const candidate of [name, `${key}.pdf`]) {
      const file = app.vault.getFileByPath(normalizePath(`${settings.pdfFolder}/${candidate}`));
      const owner = file ? findNoteForPdf(app, file)?.key : undefined;
      if (file && (!owner || owner === key)) return { pdf: file };
    }
    const path = freeNotePath(app, settings.pdfFolder, name.replace(/\.pdf$/, ""), "pdf");
    let sourceProblem = "";
    if (source) {
      try {
        const got = source.bytes ? { status: 200, bytes: source.bytes } : await http.getBytes(source.url);
        if (got.status === 200 && isPdf(got.bytes)) {
          await ensureFolder(app, settings.pdfFolder);
          return { pdf: await app.vault.createBinary(path, got.bytes) };
        }
        sourceProblem = got.status === 200 ? S.importNotPdf : `HTTP ${got.status}`;
      } catch (e) {
        sourceProblem = e instanceof Error ? e.message : String(e);
      }
    }
    const url = pdfDownloadUrl(meta);
    if (!url && source) return { pdf: null, problem: S.importPdfFailed(sourceProblem, settings.pdfFolder, name, source.url) };
    if (!url) return { pdf: null, problem: S.importNoPdfUrl(settings.pdfFolder, name) };
    const failed = (reason: string) => ({ pdf: null, problem: S.importPdfFailed(reason, settings.pdfFolder, name, url) });
    try {
      const res = await http.getBytes(url);
      if (res.status !== 200) return failed(`HTTP ${res.status}`);
      if (!isPdf(res.bytes)) return failed(S.importNotPdf);
      await ensureFolder(app, settings.pdfFolder);
      return { pdf: await app.vault.createBinary(path, res.bytes) };
    } catch (e) {
      return failed(e instanceof Error ? e.message : String(e));
    }
  }

  /**
   * A PDF that still has a made-up name (its key or arXiv id, as Paper+ used to save PDFs and arXiv names
   * downloads) is renamed to the paper's title, when that name is free. Its annotations follow it: they are
   * kept under the paper's key, not the file name.
   */
  private async nameByTitle(pdf: TFile, meta: PaperMeta, key: string): Promise<TFile> {
    const { app } = this.plugin;
    const name = pdfFileName(meta.title);
    if (pdf.name === name || !autoNamedPdf(pdf.basename, key, meta.arxiv)) return pdf;
    const folder = pdf.parent && !pdf.parent.isRoot() ? `${pdf.parent.path}/` : "";
    const path = normalizePath(`${folder}${name}`);
    if (app.vault.getAbstractFileByPath(path)) return pdf;
    await app.fileManager.renameFile(pdf, path);
    return pdf;
  }
}
