import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString, type PDFObject } from "@cantoo/pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { expect, test } from "vitest";
import type { Annotation } from "../src/annotations/model";
import { ExportError, exportAnnotatedPdf } from "../src/export/pdf";
import type { Stroke } from "../src/ink/model";

const rec = { ts: Date.UTC(2026, 11, 10, 9, 0, 0), created: Date.UTC(2026, 11, 9, 8, 0, 0), author: "mac-0000" };
const annotations: Annotation[] = [
  { ...rec, id: "h1", kind: "highlight", page: 1, color: "#ffd400", rects: [[72, 700, 300, 712], [72, 686, 200, 698]], quote: "The dominant", comment: "Key claim" },
  { ...rec, id: "u1", kind: "underline", page: 1, color: "#2ea8e5", rects: [[72, 650, 250, 662]] },
  { ...rec, id: "n1", kind: "note", page: 1, color: "#ff6666", rects: [[500, 700, 516, 716]], comment: "注意：公式 (2)" },
];
const strokes: Stroke[] = [
  { ...rec, id: "s1", page: 1, tool: "pen", color: "#000000", width: 2, opacity: 1, points: [[100, 400, 0.5], [150, 420, 0.5], [200, 410, 0.5]] },
  { ...rec, id: "s2", page: 1, tool: "highlighter", color: "#ffd400", width: 12, opacity: 0.4, points: [[100, 300, 0.5], [250, 300, 0.5]] },
];

/** Subtypes and the first highlight's comment as pdf.js (Obsidian's and Firefox's viewer) reads page 1, opening without a password. */
async function readWithPdfjs(bytes: Uint8Array): Promise<{ subtypes: string[]; rects: number[][]; comment?: string }> {
  const task = getDocument({ data: bytes.slice() });
  try {
    const pdf = await task.promise;
    const list = (await (await pdf.getPage(1)).getAnnotations()) as Array<{ subtype: string; rect: number[]; contentsObj?: { str: string } }>;
    return { subtypes: list.map((a) => a.subtype), rects: list.map((a) => a.rect), comment: list[1]?.contentsObj?.str };
  } finally {
    await task.destroy();
  }
}

async function samplePdf(edit?: (doc: PDFDocument) => void): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Attention Is All You Need");
  const page = doc.addPage([612, 792]);
  doc.addPage([612, 792]);
  const link = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [0, 0, 10, 10], A: { S: "URI", URI: PDFString.of("https://example.com") } });
  page.node.addAnnot(doc.context.register(link));
  edit?.(doc);
  return doc.save();
}

function annots(doc: PDFDocument, pageIndex = 0): PDFDict[] {
  const arr = doc.getPage(pageIndex).node.Annots();
  if (!arr) return [];
  return Array.from({ length: arr.size() }, (_, i) => arr.lookup(i, PDFDict));
}
const name = (d: PDFDict, key: string): string | undefined => d.lookupMaybe(PDFName.of(key), PDFName)?.decodeText();
const text = (d: PDFDict, key: string): string | undefined => {
  const v: PDFObject | undefined = d.lookup(PDFName.of(key));
  return v instanceof PDFHexString || v instanceof PDFString ? v.decodeText() : undefined;
};
const numbers = (d: PDFDict, key: string): number[] =>
  d.lookup(PDFName.of(key), PDFArray).asArray().map((n) => (n as PDFNumber).asNumber());

test("writes highlight, underline, note and ink annotations next to the PDF's own", async () => {
  const out = await exportAnnotatedPdf(await samplePdf(), annotations, strokes);
  expect(out).toMatchObject({ written: 5, skipped: 0 });
  const doc = await PDFDocument.load(out.bytes);
  const page1 = annots(doc);
  expect(page1.map((d) => name(d, "Subtype"))).toEqual(["Link", "Highlight", "Underline", "Text", "Ink", "Ink"]);
  const [, hl, ul, note, pen, marker] = page1 as [PDFDict, PDFDict, PDFDict, PDFDict, PDFDict, PDFDict];
  expect(numbers(hl, "QuadPoints")).toEqual([72, 712, 300, 712, 72, 700, 300, 700, 72, 698, 200, 698, 72, 686, 200, 686]);
  expect(numbers(hl, "Rect")).toEqual([71, 685, 301, 713]);
  expect(text(hl, "Contents")).toBe("Key claim");
  expect(text(hl, "NM")).toBe("h1");
  expect(text(hl, "M")).toBe("D:20261210090000Z");
  expect(text(note, "Contents")).toBe("注意：公式 (2)");
  expect(name(note, "Name")).toBe("Comment");
  expect(text(ul, "Contents")).toBeUndefined();
  for (const d of [hl, ul, pen, marker]) expect(d.lookup(PDFName.of("AP"), PDFDict).has(PDFName.of("N"))).toBe(true);
  expect(numbers(pen, "C")).toEqual([0, 0, 0]);
  // Highlights and highlighter ink carry their opacity in a pre-blended color, not /CA: Preview (PDFKit) ignores /CA.
  expect(numbers(hl, "C")).toEqual([1, 0.924, 0.55]);
  expect(numbers(marker, "C")).toEqual([1, 0.932, 0.6]);
  for (const d of [hl, marker]) expect(d.has(PDFName.of("CA"))).toBe(false);
  expect(annots(doc, 1)).toEqual([]);
  expect(doc.getTitle()).toBe("Attention Is All You Need");
});

test("pdf.js reads the same annotations back", async () => {
  const out = await exportAnnotatedPdf(await samplePdf(), annotations, strokes);
  const read = await readWithPdfjs(out.bytes);
  expect(read.subtypes).toEqual(["Link", "Highlight", "Underline", "Text", "Ink", "Ink"]);
  expect(read.rects[1]).toEqual([71, 685, 301, 713]);
  expect(read.comment).toBe("Key claim");
});

test("records for pages the PDF doesn't have are skipped and counted; tombstones are never written", async () => {
  const extra: Annotation = { ...annotations[0]!, id: "far", page: 9 };
  const gone = { ...annotations[1]!, id: "gone", deleted: true } as Annotation;
  const out = await exportAnnotatedPdf(await samplePdf(), [...annotations, extra, gone], strokes);
  expect(out).toMatchObject({ written: 5, skipped: 1 });
});

test("a page with an offset MediaBox and /Rotate keeps the record's own coordinates", async () => {
  const bytes = await samplePdf((doc) => {
    const p = doc.getPage(1);
    p.setMediaBox(50, 50, 612, 792);
    p.node.set(PDFName.of("Rotate"), PDFNumber.of(90));
  });
  const hl: Annotation = { ...annotations[0]!, page: 2, rects: [[100, 600, 200, 612]] };
  const doc = await PDFDocument.load((await exportAnnotatedPdf(bytes, [hl], [])).bytes);
  expect(numbers(annots(doc, 1)[0]!, "Rect")).toEqual([99, 599, 201, 613]);
});

test("a PDF encrypted with only an owner password exports, and the copy opens without a password", async () => {
  for (const algorithm of ["AES-256", "RC4-128"] as const) {
    const bytes = await samplePdf((doc) => doc.encrypt({ ownerPassword: "owner", userPassword: "", algorithm, allowWeakCryptography: true }));
    const out = await exportAnnotatedPdf(bytes, annotations, strokes);
    // The copy is written decrypted, so every reader (and pdf-lib itself) opens it as a plain PDF, title included.
    const read = await readWithPdfjs(out.bytes);
    expect(read.subtypes).toEqual(["Link", "Highlight", "Underline", "Text", "Ink", "Ink"]);
    expect(read.comment).toBe("Key claim");
    const doc = await PDFDocument.load(out.bytes);
    expect(doc.isEncrypted).toBe(false);
    expect(doc.getTitle()).toBe("Attention Is All You Need");
  }
});

test("a PDF that needs a password to open, or isn't a PDF, fails with a reason", async () => {
  const locked = await samplePdf((doc) => doc.encrypt({ ownerPassword: "owner", userPassword: "secret" }));
  await expect(exportAnnotatedPdf(locked, annotations, [])).rejects.toMatchObject({ reason: "password" });
  const garbage = new TextEncoder().encode("<html>not a pdf</html>");
  const err = await exportAnnotatedPdf(garbage, annotations, []).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ExportError);
  expect(err).toMatchObject({ reason: "unreadable" });
});

test("pages that share one /Annots array each get only their own annotations", async () => {
  const pdf = await samplePdf((doc) => {
    doc.addPage([612, 792]);
    const shared = doc.context.register(doc.context.obj([]));
    for (const page of doc.getPages()) page.node.set(PDFName.of("Annots"), shared);
  });
  const { bytes, written } = await exportAnnotatedPdf(pdf, [annotations[0]!], []);
  expect(written).toBe(1);
  const out = await PDFDocument.load(bytes);
  expect([0, 1, 2].map((i) => annots(out, i).map((d) => name(d, "Subtype")))).toEqual([["Highlight"], [], []]);
});

test("a text box exports as FreeText (Chinese too) and an area as a Square around it", async () => {
  const extra: Annotation[] = [
    { ...rec, id: "t1", kind: "text", page: 1, color: "#ff6666", rects: [[100, 648, 300, 700]], comment: "注意 this", fontSize: 20 },
    { ...rec, id: "t2", kind: "text", page: 1, color: "#2ea8e5", rects: [[100, 600, 300, 618.2]], comment: "Plain text", fontSize: 14 },
    { ...rec, id: "i1", kind: "image", page: 1, color: "#2ea8e5", rects: [[100, 300, 300, 500]], comment: "the model" },
  ];
  const out = await exportAnnotatedPdf(await samplePdf(), extra, []);
  expect(out).toMatchObject({ written: 3, skipped: 0 });
  const doc = await PDFDocument.load(out.bytes);
  const [, chinese, plain, square] = annots(doc);
  expect(name(chinese!, "Subtype")).toBe("FreeText");
  expect(text(chinese!, "Contents")).toBe("注意 this");
  expect(text(chinese!, "DA")).toBe("/Helv 20 Tf 1 0.4 0.4 rg");
  // Helvetica can't draw 注意: no appearance, readers build one from /DA.
  expect(chinese!.has(PDFName.of("AP"))).toBe(false);
  expect(plain!.lookup(PDFName.of("AP"), PDFDict).has(PDFName.of("N"))).toBe(true);
  expect(name(square!, "Subtype")).toBe("Square");
  expect(numbers(square!, "Rect")).toEqual([100, 300, 300, 500]);
  expect(text(square!, "Contents")).toBe("the model");

  const task = getDocument({ data: out.bytes.slice() });
  try {
    const list = (await (await (await task.promise).getPage(1)).getAnnotations()) as Array<{ subtype: string; rect: number[]; contentsObj?: { str: string } }>;
    expect(list.map((a) => a.subtype)).toEqual(["Link", "FreeText", "FreeText", "Square"]);
    expect(list[1]?.contentsObj?.str).toBe("注意 this");
    expect(list[3]?.rect).toEqual([100, 300, 300, 500]);
  } finally {
    await task.destroy();
  }
});
