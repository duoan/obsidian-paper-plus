import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFInvalidObject,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFString,
  type PDFObject,
  type PDFPage,
} from "@cantoo/pdf-lib";
import type { Annotation, PdfRect } from "../annotations/model";
import { strokeOutline } from "../ink/geometry";
import type { Stroke } from "../ink/model";
import { boundsOf, hexToRgb, highlightStream, inkStream, pdfDate, quadPoints, tint, underlineStream } from "./appearance";

export type ExportFailure = "password" | "unreadable";

export class ExportError extends Error {
  constructor(
    readonly reason: ExportFailure,
    message: string,
  ) {
    super(message);
    this.name = "ExportError";
  }
}

export interface ExportResult {
  bytes: Uint8Array;
  /** Annotations and strokes written. */
  written: number;
  /** Records on pages this PDF doesn't have. */
  skipped: number;
}

/** Highlight opacity, as the reader draws it. */
const HIGHLIGHT_ALPHA = 0.45;
/** Print; for notes also NoZoom and NoRotate, so the icon stays a fixed size. */
const FLAG_PRINT = 4;
const FLAG_NOTE = 4 | 8 | 16;

const pdfText = (s: string): PDFHexString => PDFHexString.fromText(s);

async function load(pdf: ArrayBuffer | Uint8Array): Promise<PDFDocument> {
  try {
    // An empty password opens PDFs that are encrypted only against editing (common for publisher PDFs).
    return await PDFDocument.load(pdf, { password: "", updateMetadata: false });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/password|encrypt/i.test(message)) throw new ExportError("password", message);
    throw new ExportError("unreadable", message);
  }
}

/**
 * A copy of `pdf` with the paper's annotations and ink written in as standard PDF annotations (Highlight, Underline,
 * Text, Ink, each with an appearance stream where readers need one). The PDF's own annotations and metadata are kept.
 */
export async function exportAnnotatedPdf(
  pdf: ArrayBuffer | Uint8Array,
  annotations: Annotation[],
  strokes: Stroke[],
  opts: { author?: string } = {},
): Promise<ExportResult> {
  const doc = await load(pdf);
  const pages = doc.getPages();
  const author = opts.author ?? "Paper Plus";
  let written = 0;
  let skipped = 0;
  const place = (pageNumber: number, build: (page: PDFPage) => PDFDict): void => {
    const page = pages[pageNumber - 1];
    if (!page) {
      skipped++;
      return;
    }
    const dict = build(page);
    ownAnnots(doc, page);
    page.node.addAnnot(doc.context.register(dict));
    written++;
  };

  for (const a of annotations) {
    if (a.deleted || a.rects.length === 0) continue;
    place(a.page, (page) => annotationDict(doc, page, a, author));
  }
  for (const s of strokes) {
    if (s.deleted || s.points.length === 0) continue;
    place(s.page, (page) => inkDict(doc, page, s, author));
  }
  dropStaleXrefs(doc);
  return { bytes: await doc.save(), written, skipped };
}

/**
 * Gives the page an /Annots array of its own when it refers to one by reference, which other pages
 * may share (pdf-lib's addAnnot appends to the referenced array, so every sharing page would get
 * the annotation).
 */
function ownAnnots(doc: PDFDocument, page: PDFPage): void {
  if (!(page.node.get(PDFName.of("Annots")) instanceof PDFRef)) return;
  page.node.set(PDFName.of("Annots"), doc.context.obj(page.node.Annots()?.asArray() ?? []));
}

/** What a source cross-reference stream says about the trailer, or null for any other object. */
interface StaleXref {
  info?: PDFRef;
  id?: PDFObject;
  encrypt?: PDFRef;
}

function staleXref(doc: PDFDocument, obj: PDFObject): StaleXref | null {
  if (obj instanceof PDFRawStream) {
    if (obj.dict.lookup(PDFName.of("Type")) !== PDFName.of("XRef")) return null;
    const ref = (key: string): PDFRef | undefined => {
      const v = obj.dict.get(PDFName.of(key));
      return v instanceof PDFRef ? v : undefined;
    };
    return { info: ref("Info"), id: obj.dict.get(PDFName.of("ID")), encrypt: ref("Encrypt") };
  }
  if (!(obj instanceof PDFInvalidObject)) return null;
  // A decrypting load can't parse the (never encrypted) cross-reference stream and keeps its raw bytes.
  const bytes = new Uint8Array(obj.sizeInBytes());
  obj.copyBytesInto(bytes, 0);
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048)).split(/\bstream\b/)[0] ?? "";
  if (!/\/Type\s*\/XRef\b/.test(head)) return null;
  const ref = (key: string): PDFRef | undefined => {
    const m = new RegExp(`/${key}\\s+(\\d+)\\s+(\\d+)\\s+R`).exec(head);
    return m ? PDFRef.of(Number(m[1]), Number(m[2])) : undefined;
  };
  const id = /\/ID\s*\[\s*<([0-9a-fA-F]*)>\s*<([0-9a-fA-F]*)>\s*\]/.exec(head);
  return { info: ref("Info"), encrypt: ref("Encrypt"), id: id ? doc.context.obj([PDFHexString.of(id[1] ?? ""), PDFHexString.of(id[2] ?? "")]) : undefined };
}

/**
 * pdf-lib keeps the source's cross-reference streams as ordinary objects. They still name the source's /Encrypt (so a
 * parser that reads them takes the decrypted copy for an encrypted one), and after a decrypting load they are the only
 * place the document's /Info is left. Take /Info and /ID back from them, then drop them and the orphaned encryption
 * dictionary: save() writes a fresh cross-reference.
 */
function dropStaleXrefs(doc: PDFDocument): void {
  const { context } = doc;
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    const xref = staleXref(doc, obj);
    if (!xref) continue;
    if (!context.trailerInfo.Info && xref.info && context.lookup(xref.info) instanceof PDFDict) context.trailerInfo.Info = xref.info;
    if (!context.trailerInfo.ID && xref.id) context.trailerInfo.ID = xref.id;
    if (xref.encrypt && !context.trailerInfo.Encrypt) context.delete(xref.encrypt);
    context.delete(ref);
  }
}

/** Entries every annotation carries. */
function common(page: PDFPage, rec: { id: string; ts: number; created: number; color: string }, author: string): Record<string, unknown> {
  return {
    Type: "Annot",
    P: page.ref,
    NM: pdfText(rec.id),
    T: pdfText(author),
    M: PDFString.of(pdfDate(rec.ts)),
    CreationDate: PDFString.of(pdfDate(rec.created)),
    C: hexToRgb(rec.color),
  };
}

/** A Form XObject drawing `content` in user space over `rect`; GS0 carries the blend mode. */
function appearance(doc: PDFDocument, rect: PdfRect, content: string, multiply: boolean): PDFRef {
  const stream = doc.context.flateStream(content, {
    Type: "XObject",
    Subtype: "Form",
    BBox: rect,
    Resources: { ExtGState: { GS0: { Type: "ExtGState", BM: multiply ? "Multiply" : "Normal" } } },
  });
  return doc.context.register(stream);
}

function annotationDict(doc: PDFDocument, page: PDFPage, a: Annotation, author: string): PDFDict {
  const base = common(page, a, author);
  const contents = a.comment?.trim() ? { Contents: pdfText(a.comment) } : {};
  if (a.kind === "note") {
    return doc.context.obj({ ...base, ...contents, Subtype: "Text", Name: "Comment", Open: false, F: FLAG_NOTE, Rect: a.rects[0] });
  }
  const rect = boundsOf(a.rects, 1);
  const highlight = a.kind === "highlight";
  // The reader draws highlights multiplied at HIGHLIGHT_ALPHA; a tinted color multiplied at full opacity is the same.
  const rgb = highlight ? tint(hexToRgb(a.color), HIGHLIGHT_ALPHA) : hexToRgb(a.color);
  const content = highlight ? highlightStream(a.rects, rgb) : underlineStream(a.rects, rgb);
  return doc.context.obj({
    ...base,
    ...contents,
    Subtype: highlight ? "Highlight" : "Underline",
    F: FLAG_PRINT,
    Rect: rect,
    QuadPoints: quadPoints(a.rects),
    C: rgb,
    AP: { N: appearance(doc, rect, content, highlight) },
  });
}

function inkDict(doc: PDFDocument, page: PDFPage, s: Stroke, author: string): PDFDict {
  const rect = boundsOf(
    s.points.map(([x, y]) => [x, y, x, y] as PdfRect),
    s.width,
  );
  const highlighter = s.tool === "highlighter";
  // Highlighter strokes are multiplied, so their opacity goes into the color; a see-through pen keeps /CA.
  const rgb = highlighter ? tint(hexToRgb(s.color), s.opacity) : hexToRgb(s.color);
  return doc.context.obj({
    ...common(page, s, author),
    Subtype: "Ink",
    F: FLAG_PRINT,
    Rect: rect,
    InkList: [s.points.flatMap(([x, y]) => [x, y])],
    BS: { W: s.width },
    C: rgb,
    ...(!highlighter && s.opacity < 1 ? { CA: s.opacity } : {}),
    AP: { N: appearance(doc, rect, inkStream(strokeOutline(s), rgb), highlighter) },
  });
}
