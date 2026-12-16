import type { LogRecord } from "../store/log";

export type AnnotationKind = "highlight" | "underline" | "note" | "text" | "image";
export const ANNOTATION_KINDS: readonly AnnotationKind[] = ["highlight", "underline", "note", "text", "image"];

/** [x1, y1, x2, y2] in PDF user space, x1 < x2 and y1 < y2 (y grows upwards). */
export type PdfRect = [number, number, number, number];

export interface Annotation extends LogRecord {
  kind: AnnotationKind;
  /** 1-based page number. */
  page: number;
  /** Line boxes for highlights/underlines; one icon box for notes; the box for text or an area. */
  rects: PdfRect[];
  /** CSS hex color. */
  color: string;
  quote?: string;
  /** A note's or highlight's comment; a text box's text. */
  comment?: string;
  /** A text box's font size in PDF points. */
  fontSize?: number;
  /** When the annotation was first made (ts changes on every edit). */
  created: number;
  /** Device id that made it. */
  author: string;
}

/** Top edge of an annotation in PDF space (largest y), for sorting top-to-bottom. */
export function annotationTop(a: Annotation): number {
  return a.rects.reduce((top, r) => Math.max(top, r[3]), -Infinity);
}
