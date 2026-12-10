const ANNOTATED = /\.annotated\.pdf$/i;

/** Whether a path is an exported annotated copy (`x.annotated.pdf`). */
export function isAnnotatedCopy(path: string): boolean {
  return ANNOTATED.test(path) && !/(^|\/)\.?annotated\.pdf$/i.test(path);
}

/** Where the annotated copy of a PDF goes: next to it, `x.pdf` → `x.annotated.pdf`. A copy maps to itself. */
export function annotatedPath(pdfPath: string): string {
  if (isAnnotatedCopy(pdfPath)) return pdfPath;
  return `${pdfPath.replace(/\.pdf$/i, "")}.annotated.pdf`;
}
