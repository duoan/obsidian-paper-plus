import { isInReferencesRegion, isReferencesHeading, type RefRegion } from "./detect";
import { joinLines } from "./extract";
import { groupLines, type TextItemLite, type TextLine } from "./types";

/**
 * The reference list read from the page text, for PDFs whose citations aren't links: where each entry starts, and
 * what a citation of it looks like ([12], or first author and year).
 */
export interface Bibliography {
  style: "numeric" | "author-year";
  entries: BibEntry[];
}

export interface BibEntry {
  /** 1-based page of the entry's first line. */
  page: number;
  /** The first line's left edge, and a y just above its baseline (PDF user space), as a link destination. */
  x: number;
  top: number;
  /** [12] or "12." in a numbered list. */
  label: number | null;
  /** Words of the first author's name, folded (see `foldName`): "van den Oord, Aaron" → van, den, oord. */
  firstAuthor: string[];
  /** Years in the entry, with their letter (2015b). */
  years: string[];
  /** One author: no "and" or "&" before the year. Tells "Graves (2013)" from "Graves et al. (2013)". */
  soloAuthor: boolean;
  text: string;
}

/** A citation: by number, or by first author's surname, year, second author (of two), and how many authors (3: et al.). */
export type CitationKey = { label: number } | { name: string; year: string; second?: string; authors: 1 | 2 | 3 };

interface Placed {
  page: number;
  /** 0 = left (or only) column, 1 = right. */
  col: number;
  line: TextLine;
}

const BRACKET_LABEL = /^\[(\d{1,3})\]/;
const DOTTED_LABEL = /^(\d{1,3})\.\s/;
/**
 * A year as references print it (2015, 2015b), not part of an arXiv id (2005.14165) or a DOI (10.1000/2019.5).
 * The year is group 1; the character before it is matched rather than looked behind, which iOS before 16.4 can't parse.
 */
const YEAR = /(?:^|[^\d.])((?:19|20)\d{2}[a-z]?)(?![\p{L}\d]|\.\d)/gu;
/** Accents some PDFs set as separate characters ("N´ev´eol"). */
const SPACING_ACCENTS = /[´¨`ˆ˜ˇ˘˙˚˛˝¯]\s?/g;
/** How far right of the column's edge a label may start: labels are often right-aligned ("[9]" under "[10]"). */
const LABEL_SLACK = 12;
/** A gap this many times the usual line pitch separates two entries in a list without indents. */
const ENTRY_GAP = 1.3;

/** A name as citations are compared: without accents or apostrophes, lower case ("N´ev´eol" → "neveol"). */
export function foldName(s: string): string {
  return s.replace(SPACING_ACCENTS, "").normalize("NFD").replace(/\p{M}/gu, "").replace(/['’]/g, "").toLowerCase();
}

/**
 * A page's lines, column by column. Two columns unless runs crossing the middle carry a quarter of the text
 * (a running header or a watermark crosses it on two-column pages too).
 */
function pageColumns(items: TextItemLite[], width: number): TextLine[][] {
  const half = width / 2;
  const text = items.filter((i) => i.str.trim() !== "");
  const total = text.reduce((sum, i) => sum + i.w, 0);
  const crossing = text.filter((i) => i.x < half - 10 && i.x + i.w > half + 10).reduce((sum, i) => sum + i.w, 0);
  if (crossing > 0.25 * total) return [groupLines(text)];
  return [groupLines(text.filter((i) => i.x < half)), groupLines(text.filter((i) => i.x >= half))];
}

/** The reference list's lines in reading order, without its heading, running headers and page numbers. */
function listLines(pages: TextItemLite[][], region: RefRegion, widths: number[]): Placed[] {
  const last = region.end?.page ?? pages.length;
  const all: Placed[] = [];
  for (let p = region.start.page; p <= last; p++) {
    const width = widths[p - 1] ?? 612;
    pageColumns(pages[p - 1] ?? [], width).forEach((lines, col) => {
      for (const line of lines) all.push({ page: p, col, line });
    });
  }
  const pagesOf = new Map<string, Set<number>>();
  const edges = new Map<number, { top: number; bottom: number }>();
  for (const { page, line } of all) {
    pagesOf.set(line.text, (pagesOf.get(line.text) ?? new Set()).add(page));
    const e = edges.get(page) ?? { top: -Infinity, bottom: Infinity };
    edges.set(page, { top: Math.max(e.top, line.y), bottom: Math.min(e.bottom, line.y) });
  }
  // A running header, footer or page number: at the page's top or bottom, and the same on other pages (or a number).
  const furniture = ({ page, line }: Placed): boolean => {
    const e = edges.get(page)!;
    if (line.y < e.top - 1 && line.y > e.bottom + 1) return false;
    return /^\d{1,4}$/.test(line.text) || (pagesOf.get(line.text)?.size ?? 0) > 1;
  };
  return all.filter((placed) => {
    const { page, line } = placed;
    if (furniture(placed) || isReferencesHeading(line.text)) return false;
    return isInReferencesRegion({ page, y: line.y, x: line.x }, region, widths[page - 1] ?? 612);
  });
}

/** Lines grouped by page and column, each group with its left edge. */
function segments(lines: Placed[]): Array<{ lines: Placed[]; left: number }> {
  const out: Array<{ lines: Placed[]; left: number }> = [];
  for (const placed of lines) {
    const current = out.at(-1);
    const first = current?.lines[0];
    if (current && first && first.page === placed.page && first.col === placed.col) {
      current.lines.push(placed);
      current.left = Math.min(current.left, placed.line.x);
    } else out.push({ lines: [placed], left: placed.line.x });
  }
  return out;
}

/** The usual distance between two lines of the list (the lower quartile, so gaps between entries don't count). */
function linePitch(segs: Array<{ lines: Placed[] }>): number {
  const pitches: number[] = [];
  for (const s of segs) for (let i = 1; i < s.lines.length; i++) pitches.push(s.lines[i - 1]!.line.y - s.lines[i]!.line.y);
  const sorted = pitches.filter((d) => d > 0).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 4)] ?? 0;
}

/** Which lines start an entry, for each style of list. */
function entryStarts(lines: Placed[]): { numeric: boolean; starts: Set<Placed>; labels: Map<Placed, number> } {
  const segs = segments(lines);
  const labels = new Map<Placed, number>();
  const labelled = (re: RegExp): void => {
    for (const s of segs) {
      for (const p of s.lines) {
        const m = re.exec(p.line.text);
        if (m && p.line.x <= s.left + LABEL_SLACK) labels.set(p, Number(m[1]));
      }
    }
  };
  labelled(BRACKET_LABEL);
  if (labels.size < 3) {
    labels.clear();
    labelled(DOTTED_LABEL);
  }
  if (labels.size >= 3) return { numeric: true, starts: new Set(labels.keys()), labels };

  labels.clear();
  const starts = new Set<Placed>();
  const pitch = linePitch(segs);
  let lastText = "";
  for (const s of segs) {
    const hanging = s.lines.some((p) => p.line.x >= s.left + 4 && p.line.x <= s.left + 40);
    s.lines.forEach((p, i) => {
      let start: boolean;
      if (hanging) start = p.line.x <= s.left + 2;
      else if (i === 0) start = lastText === "" || /\.\s*$/.test(lastText); // a column break: did the last entry end?
      else start = s.lines[i - 1]!.line.y - p.line.y > ENTRY_GAP * pitch;
      if (start) starts.add(p);
      lastText = p.line.text;
    });
  }
  return { numeric: false, starts, labels };
}

const PARTICLE = /^(?:van|von|de|der|den|di|da|du|le|la|del|della|dos|ten|ter)$/;

/**
 * Folded words of the first author's name: the text before the first comma, "and", "&", or a word ending in ". ".
 * None when that isn't a name (more than five words, or lower-case words other than "van", "de" and the like).
 */
function firstAuthorWords(text: string): string[] {
  const body = text.replace(/^\[\d{1,3}\]\s*|^\d{1,3}\.\s+/, "");
  // A comma, "and", or a full stop after a lower-case letter (the letter is group 1 and stays in the name).
  const cut = /,|\s(?:and|&)\s|(\p{Ll})\.\s/u.exec(body);
  const name = cut ? body.slice(0, cut.index + (cut[1]?.length ?? 0)) : body.slice(0, 60);
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 5 || words.some((w) => /^\p{Ll}/u.test(w) && !PARTICLE.test(w))) return [];
  return foldName(name)
    .split(/[^\p{L}-]+/u)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length > 1);
}

/** The reference list as entries, or null when none are found. `pages` and `widths` are indexed by page - 1. */
export function parseBibliography(pages: TextItemLite[][], region: RefRegion, widths: number[]): Bibliography | null {
  const lines = listLines(pages, region, widths);
  const { numeric, starts, labels } = entryStarts(lines);
  const groups: Placed[][] = [];
  for (const p of lines) {
    if (starts.has(p)) groups.push([p]);
    else groups.at(-1)?.push(p);
  }
  if (!groups.length) return null;
  const entries = groups.map((group): BibEntry => {
    const first = group[0]!;
    const text = joinLines(group.map((p) => p.line));
    const years = [...text.matchAll(YEAR)].map((m) => ({ year: m[1]!, index: m.index + m[0].length - m[1]!.length }));
    return {
      page: first.page,
      x: first.line.x,
      top: first.line.y + 0.75 * first.line.h,
      label: labels.get(first) ?? null,
      firstAuthor: numeric ? [] : firstAuthorWords(text),
      years: years.map((y) => y.year),
      soloAuthor: !/\s(?:and|&)\s/.test(text.slice(0, Math.min(years[0]?.index ?? 150, 150))),
      text,
    };
  });
  return { style: numeric ? "numeric" : "author-year", entries };
}

/**
 * The entry a citation refers to: by number, or by first author and year. Between entries with both, the second
 * author decides, then whether the citation names one author or several.
 */
export function matchCitation(bib: Bibliography, key: CitationKey): BibEntry | null {
  if ("label" in key) return bib.style === "numeric" ? (bib.entries.find((e) => e.label === key.label) ?? null) : null;
  if (bib.style !== "author-year") return null;
  const hits = bib.entries.filter((e) => e.firstAuthor.includes(key.name) && e.years.includes(key.year));
  if (hits.length < 2) return hits[0] ?? null;
  const second = key.second;
  const bySecond = second ? hits.find((e) => foldName(e.text).includes(second)) : undefined;
  return bySecond ?? hits.find((e) => e.soloAuthor === (key.authors === 1)) ?? hits[0]!;
}
