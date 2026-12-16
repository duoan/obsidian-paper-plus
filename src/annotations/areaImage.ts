import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PdfRect } from "./model";

/** Smallest side of an area, in PDF points: a click or a thin drag makes none. */
const MIN_SIDE = 4;
/** Area images are rendered at 200 dpi (PDF points are 1/72 inch)... */
const SCALE = 200 / 72;
/** ...unless their longer side would pass this many pixels. */
const MAX_SIDE = 3000;

const round = (v: number): number => Math.round(v * 100) / 100;

/** The area between where a drag started and ended (PDF space), or null if a side is under 4 points. */
export function areaFromPoints(a: [number, number], b: [number, number]): PdfRect | null {
  const rect: PdfRect = [round(Math.min(a[0], b[0])), round(Math.min(a[1], b[1])), round(Math.max(a[0], b[0])), round(Math.max(a[1], b[1]))];
  return rect[2] - rect[0] < MIN_SIDE || rect[3] - rect[1] < MIN_SIDE ? null : rect;
}

/** Where an area's image is kept: in the paper's (hidden) data folder. */
export function imagePath(dataFolder: string, paperKey: string, id: string): string {
  return `${dataFolder}/${paperKey}/images/${id}.png`;
}

/**
 * How to render an area: the scale, the canvas size, and the offsets for pdf.js's
 * `page.getViewport({ scale, offsetX, offsetY, rotation: 0 })` that put the area's top-left corner at the canvas origin.
 * `viewBox` is the page's box, [x1, y1, x2, y2].
 */
export function areaRender(rect: PdfRect, viewBox: number[]): { scale: number; width: number; height: number; offsetX: number; offsetY: number } {
  const [left = 0, , , top = 0] = viewBox;
  const w = rect[2] - rect[0];
  const h = rect[3] - rect[1];
  const scale = Math.min(SCALE, MAX_SIDE / Math.max(w, h));
  // Nudged down so a side that should be exactly the limit doesn't round up past it.
  const px = (v: number): number => Math.max(1, Math.ceil(v * scale - 1e-6));
  return { scale, width: px(w), height: px(h), offsetX: -(rect[0] - left) * scale, offsetY: -(top - rect[3]) * scale };
}

/** A PNG of an area of a page, in the PDF's own colors (white paper, whatever the reader's page color). */
export async function renderAreaPng(doc: PDFDocumentProxy, pageNumber: number, rect: PdfRect): Promise<ArrayBuffer> {
  const page = await doc.getPage(pageNumber);
  const r = areaRender(rect, page.view);
  const viewport = page.getViewport({ scale: r.scale, offsetX: r.offsetX, offsetY: r.offsetY, rotation: 0 });
  const canvas = activeDocument.createElement("canvas");
  canvas.width = r.width;
  canvas.height = r.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, r.width, r.height);
  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = 0; // let the memory go at once (iPad)
  if (!blob) throw new Error("Could not make the PNG");
  return blob.arrayBuffer();
}
