import type { LogRecord } from "../store/log";

export type AnnotationKind = "highlight" | "underline" | "note";
export const ANNOTATION_KINDS: readonly AnnotationKind[] = ["highlight", "underline", "note"];

/** [x1, y1, x2, y2] in PDF user space, x1 < x2 and y1 < y2 (y grows upwards). */
export type PdfRect = [number, number, number, number];

export interface Annotation extends LogRecord {
  kind: AnnotationKind;
  /** 1-based page number. */
  page: number;
  /** Line boxes for highlights/underlines; one icon box for notes. */
  rects: PdfRect[];
  /** CSS hex color. */
  color: string;
  quote?: string;
  comment?: string;
  /** When the annotation was first made (ts changes on every edit). */
  created: number;
  /** Device id that made it. */
  author: string;
}

/** Top edge of an annotation in PDF space (largest y), for sorting top-to-bottom. */
export function annotationTop(a: Annotation): number {
  return a.rects.reduce((top, r) => Math.max(top, r[3]), -Infinity);
}
