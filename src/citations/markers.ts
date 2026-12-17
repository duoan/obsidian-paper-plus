import { foldName, type CitationKey } from "./bibliography";

/**
 * Citations found in a page's text, for PDFs whose citations aren't links. `start`/`end` index the text as given (line
 * breaks included); `key` says which entry of the reference list the citation names.
 */
export interface Marker {
  start: number;
  end: number;
  key: CitationKey;
}

/** The text with line breaks undone ("recog-\nnition" → "recognition", "\n" → " "), and where each character came from. */
function unbreak(raw: string): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]!;
    if (c === "-" && raw[i + 1] === "\n" && /\p{Ll}/u.test(raw[i + 2] ?? "")) {
      i++; // a word broken at the line end: drop the hyphen and the break
      continue;
    }
    if (c === "\n" && raw[i - 1] === "-") continue; // Jimeno-\nYepes keeps its hyphen
    text += c === "\n" ? " " : c;
    at.push(i);
  }
  return { text, at };
}

/** A span of the unbroken text, as a span of the raw text. */
function span(at: number[], start: number, end: number): { start: number; end: number } {
  return { start: at[start]!, end: at[end - 1]! + 1 };
}

const BRACKETS = /\[(\s*\d{1,3}(?:\s*[,;–—-]\s*\d{1,3})*\s*)\]/g;
/** What comes before an interval or an assignment ("x ∈ [1, 2]", "= [4]"), not before a citation. */
const MATH_BEFORE = /[=<>≤≥∈∉⊂⊆+−×*/^_|:]\s*$/u;

/** Numbered citations: every number in [n, m–k] that could be a citation, each its own marker. */
export function numericMarkers(raw: string): Marker[] {
  const { text, at } = unbreak(raw);
  const out: Marker[] = [];
  for (const m of text.matchAll(BRACKETS)) {
    const before = text.slice(Math.max(0, m.index - 4), m.index);
    if (/[\p{L}\d\])]$/u.test(before) || MATH_BEFORE.test(before)) continue; // x[1], f(x)[2], = [4]
    const inner = m[1]!;
    const numbers = [...inner.matchAll(/\d+/g)];
    if (numbers.some((n) => Number(n[0]) === 0)) continue; // [0, 1] is an interval
    for (const n of numbers) {
      const start = m.index + 1 + n.index;
      out.push({ ...span(at, start, start + n[0].length), key: { label: Number(n[0]) } });
    }
  }
  return out;
}

const ACCENTS = "´¨`ˆ˜ˇ˘˙˚˛˝¯";
const PARTICLES = "[Vv]an|[Vv]on|[Dd]e|[Dd]er|[Dd]en|[Dd]i|[Dd]a|[Dd]u|[Ll]e|[Ll]a|[Dd]el|[Dd]ella|[Dd]os|[Tt]en|[Tt]er";
const WORD_CHAR = `[\\p{L}'’${ACCENTS}-]`;
/**
 * A surname: capitalised, not an acronym (WMT, LSTM) or a possessive (LeCun's), maybe after "van den" and the like.
 * A name is always followed by a space or a comma, so it runs to the end of its word; the possessive check looks ahead
 * over that word, as iOS before 16.4 can't parse a lookbehind.
 */
const NAME = `(?:(?:${PARTICLES})\\s+)*(?!${WORD_CHAR}*['’]s(?!${WORD_CHAR}))\\p{Lu}[\\p{Ll}'’${ACCENTS}]${WORD_CHAR}*`;
const YEAR = "(?:19|20)\\d{2}[a-z]?(?![\\p{L}\\d])";
/**
 * One author, two (and, &), three or more, or "et al.", then the year: after a comma ("Cho et al., 2014"), a space
 * (AAAI: "Cho et al. 2014") or an opening bracket ("Cho et al. (2014)"). Group 1 is what comes before the first name
 * (nothing, or a character that isn't part of a word), so a name only starts a word.
 */
const AUTHOR_YEAR = new RegExp(
  `(^|[^\\p{L}'’-])(${NAME})(?:(\\s+et\\s+al\\.?)|\\s+(?:and|&)\\s+(${NAME})|((?:,\\s+${NAME})+,?\\s+(?:and|&)\\s+${NAME}))?(?:,\\s*|\\s+[[(]\\s*|\\s+)(${YEAR})`,
  "gu",
);
const MORE_YEARS = new RegExp(`^\\s*,\\s*(${YEAR})`, "u");

/** The word a name is matched by: its last ("van den Oord" → oord), folded. */
const surname = (name: string): string => foldName(name).split(/\s+/).at(-1)!;

/**
 * Author-year citations: "(Gehring et al., 2016)", "Wu et al. (2016a, 2016b)", "(Hochreiter & Schmidhuber, 1997)".
 * A match `accept` turns down is tried again a word later ("Finally, Abdelnabi & Fritz (2021)" → "Abdelnabi & …").
 */
export function authorYearMarkers(raw: string, accept: (key: CitationKey) => boolean = () => true): Marker[] {
  const { text, at } = unbreak(raw);
  const out: Marker[] = [];
  const re = new RegExp(AUTHOR_YEAR);
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const start = m.index + m[1]!.length;
    const name = surname(m[2]!);
    const second = m[4] ? surname(m[4]) : undefined;
    const authors = m[3] || m[5] ? 3 : second ? 2 : 1;
    const key = (year: string): CitationKey => (second ? { name, year, second, authors } : { name, year, authors });
    if (!accept(key(m[6]!))) {
      re.lastIndex = start + 1;
      continue;
    }
    const end = m.index + m[0].length;
    out.push({ ...span(at, start, end), key: key(m[6]!) });
    let rest = end;
    for (let more = MORE_YEARS.exec(text.slice(rest)); more; more = MORE_YEARS.exec(text.slice(rest))) {
      const yearEnd = rest + more[0].length;
      if (accept(key(more[1]!))) out.push({ ...span(at, yearEnd - more[1]!.length, yearEnd), key: key(more[1]!) });
      rest = yearEnd;
    }
  }
  return out;
}
