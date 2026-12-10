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
import { ensureFolder, findPaperNote, freeNotePath, localDate, notePdfPath, upgradePaperNote } from "./paperNote";
import { sanitizeTitle } from "./sanitize";

export interface ImportResult {
  note: TFile;
  pdf: TFile | null;
  created: boolean;
  meta: PaperMeta;
  /** Why there is no PDF, for the Notice. */
  pdfProblem?: string;
}

/** A failure the user can act on; its message is shown as is. */
export class ImportError extends Error {}

/** Imports a paper: metadata from S2/arXiv/OpenAlex, the PDF when one is free to download, and its note. */
export class PaperImporter {
  constructor(private readonly plugin: PaperPlusPlugin) {}

  async import(ref: ImportRef, label: string): Promise<ImportResult> {
    const { app, settings } = this.plugin;
    const apiKey = this.plugin.s2ApiKey();
    const meta = await lookupPaper(ref, {
      arxiv: (id) => this.plugin.arxiv.fetch(id),
      s2: (r) => fetchS2Paper(this.plugin.http, r, apiKey),
      openalex: (r) => fetchOpenAlex(this.plugin.http, r),
    });
    if (!meta) throw new ImportError(S.importNoMeta(label));
    const key = paperKeyFor(meta, sanitizeTitle(meta.title));
    const existing = findPaperNote(app, key);
    const { pdf, problem } = await this.ensurePdf(meta, key, existing);
    const references = await this.plugin.referencesFor(meta);
    const pdfPath = pdf?.path;
    if (existing) {
      const note = await upgradePaperNote(app, existing, meta, { ...(pdfPath ? { pdfPath } : {}), ...(references === undefined ? {} : { references }) });
      return { note, pdf, created: false, meta, ...(problem ? { pdfProblem: problem } : {}) };
    }
    await ensureFolder(app, settings.notesFolder);
    const path = freeNotePath(app, settings.notesFolder, sanitizeTitle(meta.title));
    const text = paperNote(meta, { key, date: localDate(), ...(pdfPath ? { pdfPath } : {}), ...(references === undefined ? {} : { references }) });
    const note = await app.vault.create(path, text);
    return { note, pdf, created: true, meta, ...(problem ? { pdfProblem: problem } : {}) };
  }

  /** The PDF the note already links to, else <pdfFolder>/<key>.pdf, downloading it when it's free to. */
  private async ensurePdf(meta: PaperMeta, key: string, note: TFile | null): Promise<{ pdf: TFile | null; problem?: string }> {
    const { app, settings, http } = this.plugin;
    const linked = note ? notePdfPath(app, note) : null;
    const linkedFile = linked ? app.vault.getFileByPath(linked) : null;
    if (linkedFile) return { pdf: linkedFile };
    const path = normalizePath(`${settings.pdfFolder}/${key}.pdf`);
    const existing = app.vault.getFileByPath(path);
    if (existing) return { pdf: existing };
    const url = pdfDownloadUrl(meta);
    if (!url) return { pdf: null, problem: S.importNoPdfUrl(settings.pdfFolder, `${key}.pdf`) };
    try {
      const res = await http.getBytes(url);
      if (res.status !== 200) return { pdf: null, problem: S.importPdfFailed(`HTTP ${res.status}`) };
      if (!isPdf(res.bytes)) return { pdf: null, problem: S.importPdfFailed(S.importNotPdf) };
      await ensureFolder(app, settings.pdfFolder);
      return { pdf: await app.vault.createBinary(path, res.bytes) };
    } catch (e) {
      return { pdf: null, problem: S.importPdfFailed(e instanceof Error ? e.message : String(e)) };
    }
  }
}
