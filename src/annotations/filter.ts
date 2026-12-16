import { annotationTop, type Annotation, type AnnotationKind } from "./model";

export interface AnnotationFilter {
  /** Matched against quotes, comments and text, ignoring case. */
  query: string;
  /** Colors to keep; empty keeps all. */
  colors: Set<string>;
  /** Kinds to keep; empty keeps all. */
  kinds: Set<AnnotationKind>;
}

/** Reading order: by page, top to bottom, then as made. */
export function readingOrder(a: Annotation, b: Annotation): number {
  return a.page - b.page || annotationTop(b) - annotationTop(a) || a.created - b.created;
}

/** The live annotations a list shows for a search and filters, in reading order. */
export function filterAnnotations(list: Annotation[], f: AnnotationFilter): Annotation[] {
  const query = f.query.trim().toLowerCase();
  const colors = new Set([...f.colors].map((c) => c.toLowerCase()));
  return list
    .filter((a) => !a.deleted)
    .filter((a) => !colors.size || colors.has(a.color.toLowerCase()))
    .filter((a) => !f.kinds.size || f.kinds.has(a.kind))
    .filter((a) => !query || `${a.quote ?? ""}\n${a.comment ?? ""}`.toLowerCase().includes(query))
    .sort(readingOrder);
}
