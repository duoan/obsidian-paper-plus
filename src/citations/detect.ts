import { groupLines, type TextItemLite, type TextLine } from "./types";

/** hyperref/natbib name citation destinations `cite.<key>`; some classes use `bib.<key>` / `bib:<key>`. */
export function isCitationDestName(name: string): boolean {
  return /^cite\./i.test(name) || /^bib[.:]/i.test(name);
}

/** Destination names LaTeX/hyperref gives to things that are never references. */
const NON_CITATION_DEST =
  /^(section|subsection|subsubsection|paragraph|subparagraph|chapter|part|appendix|figure|subfigure|table|subtable|equation|AMS|footnote|Hfootnote|Item|page|algorithm|algocf|ALC|lstlisting|lstnumber|theorem|lemma|definition|corollary|proposition|remark|example|claim|assumption|hypothesis|thm|lem|prop|cor|defn|def|listing|Doc-Start)[.*@:]/i;

/**
 * What a named destination's name alone says: "citation", "other" (jump without looking at the
 * page), or "unknown" (decide by where it points). `hasCiteNames` = the document names its
 * citations `cite.*`, so any other name is not one.
 */
export function classifyNamedDest(name: string, hasCiteNames: boolean): "citation" | "other" | "unknown" {
  if (isCitationDestName(name)) return "citation";
  if (NON_CITATION_DEST.test(name) || hasCiteNames) return "other";
  return "unknown";
}

/** A point on a page in PDF user space; x is known for headings and most destinations. */
export interface PagePos {
  page: number;
  y: number;
  x?: number | null;
}

/** Where the reference list starts (its heading) and ends (the next appendix/back-matter heading, if any). */
export interface RefRegion {
  start: PagePos;
  end: PagePos | null;
}

const HEADING = /^(\d+\.?\s*)?(references|bibliography|literature cited|works cited)$/i;

/** Whether a line is the reference list's heading ("References", "7 Bibliography"). */
export function isReferencesHeading(text: string): boolean {
  return HEADING.test(text.trim());
}
const END_KEYWORD = /^((\d+|[A-Z])(\.\d+)*\.?\s+)?(appendix|appendices|supplementary|supplemental|checklist|neurips paper checklist)\b/i;
const NUMBERED_HEADING = /^(\d+|[A-Z])(\.\d+)*\.?\s+\S/;
/** "Attention Visualizations": capitalised, a few words, no year, no closing period. */
const PLAIN_HEADING = /^[A-Z][^.\d[\]]*[^.\s\d[\]]$/;
/** Lines after the heading used to learn the reference list's font size. */
const SAMPLE_LINES = 30;

/** The References heading on a line: the whole line, or one of its items (two-column lines merge). */
function headingOn(line: TextLine): PagePos | null {
  if (HEADING.test(line.text.trim())) return { page: 0, y: line.y, x: line.x };
  const items = line.items;
  for (let i = 0; i < items.length; i++) {
    const one = items[i]!.str.trim();
    const two = `${one} ${items[i + 1]?.str.trim() ?? ""}`.trim();
    if (HEADING.test(one) || (i + 1 < items.length && HEADING.test(two))) return { page: 0, y: items[i]!.y, x: items[i]!.x };
  }
  return null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * A heading that ends the reference list: appendix/supplementary/checklist, or a numbered or plain
 * heading set larger than the references. `repeated` lines (running headers) never count.
 */
function endsReferences(line: { text: string; h: number }, refHeight: number, repeated: Set<string>): boolean {
  const text = line.text.trim();
  if (text.length > 60 || repeated.has(text)) return false;
  const words = text.split(/\s+/).length;
  if (END_KEYWORD.test(text)) return line.h >= 1.1 * refHeight || words <= 4;
  if (line.h < 1.15 * refHeight) return false;
  return NUMBERED_HEADING.test(text) || (words <= 8 && PLAIN_HEADING.test(text));
}

interface Candidate {
  text: string;
  h: number;
  x: number;
  y: number;
}

/** A line, and its items separately when there are several (a heading can share a baseline with figure labels). */
function candidates(line: TextLine): Candidate[] {
  const whole = { text: line.text, h: line.h, x: line.x, y: line.y };
  if (line.items.length < 2) return [whole];
  return [whole, ...line.items.map((i) => ({ text: i.str, h: i.h, x: i.x, y: i.y }))];
}

/** Texts that occur on more than one page: running headers and footers. */
function repeatedLines(lines: Array<{ page: number; line: TextLine }>): Set<string> {
  const pages = new Map<string, Set<number>>();
  for (const { page, line } of lines) {
    for (const c of candidates(line)) {
      const text = c.text.trim();
      const seen = pages.get(text) ?? new Set<number>();
      seen.add(page);
      pages.set(text, seen);
    }
  }
  return new Set([...pages].filter(([, seen]) => seen.size > 1).map(([text]) => text));
}

/** The reference list's extent. `pages` are 1-based by index (+1); pages not loaded can be empty. */
export function findReferencesRegion(pages: TextItemLite[][]): RefRegion | null {
  const lines = pages.map((items) => groupLines(items));
  for (let p = lines.length - 1; p >= 0; p--) {
    const pageLines = lines[p]!;
    for (let i = 0; i < pageLines.length; i++) {
      const heading = headingOn(pageLines[i]!);
      if (!heading) continue;
      const after = [...pageLines.slice(i + 1).map((line) => ({ page: p + 1, line })), ...lines.slice(p + 1).flatMap((ls, k) => ls.map((line) => ({ page: p + 2 + k, line })))];
      const refHeight = median(after.slice(0, SAMPLE_LINES).map((a) => a.line.h));
      const repeated = repeatedLines(after);
      for (const a of after) {
        const hit = candidates(a.line).find((c) => endsReferences(c, refHeight, repeated));
        if (hit) return { start: { ...heading, page: p + 1 }, end: { page: a.page, y: hit.y, x: hit.x } };
      }
      return { start: { ...heading, page: p + 1 }, end: null };
    }
  }
  return null;
}

/** Whether `a` comes strictly before `b` in reading order (pages, then columns when both x are known, then top to bottom). */
function before(a: PagePos, b: PagePos, pageWidth: number): boolean {
  if (a.page !== b.page) return a.page < b.page;
  if (a.x != null && b.x != null) {
    const half = pageWidth / 2;
    const ca = a.x >= half ? 1 : 0;
    const cb = b.x >= half ? 1 : 0;
    if (ca !== cb) return ca < cb;
  }
  return a.y > b.y;
}

/** Whether a destination lies inside the reference list. */
export function isInReferencesRegion(target: PagePos, region: RefRegion | null, pageWidth: number): boolean {
  if (!region) return false;
  if (before(target, region.start, pageWidth)) return false;
  return !region.end || before(target, region.end, pageWidth);
}

/** Names from `getDestinations()`: a Map in pdf.js 6, a plain object in older builds. */
export function destNames(dests: unknown): string[] {
  if (dests instanceof Map) return [...dests.keys()].filter((k): k is string => typeof k === "string");
  if (dests && typeof dests === "object") return Object.keys(dests);
  return [];
}
