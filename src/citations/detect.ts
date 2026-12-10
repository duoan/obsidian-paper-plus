import { groupLines, type TextItemLite } from "./types";

/** hyperref/natbib name citation destinations `cite.<key>`; some classes use `bib.<key>` / `bib:<key>`. */
export function isCitationDestName(name: string): boolean {
  return /^cite\./i.test(name) || /^bib[.:]/i.test(name);
}

const HEADING = /^(\d+\.?\s*)?(references|bibliography)$/i;

/** The last "References"/"Bibliography" heading line, searching from the last page backwards. Pages are 1-based. */
export function findReferencesHeading(pages: TextItemLite[][]): { page: number; y: number } | null {
  for (let p = pages.length - 1; p >= 0; p--) {
    for (const line of groupLines(pages[p]!)) {
      if (HEADING.test(line.text.trim())) return { page: p + 1, y: line.y };
    }
  }
  return null;
}

/** Whether a destination lies after the references heading (later page, or lower on the same page). */
export function isInReferences(target: { page: number; y: number }, heading: { page: number; y: number } | null): boolean {
  if (!heading) return false;
  if (target.page !== heading.page) return target.page > heading.page;
  return target.y <= heading.y;
}
