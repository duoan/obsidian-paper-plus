import { groupLines, type TextItemLite } from "./types";

/** Long LLM-paper author lists can take 10+ lines before the title. */
const MAX_LINES = 14;
/** A URL or DOI at the end of the text that stops at a character URLs break after. */
const URL_CUT = /(?:https?:\/\/|doi\.org\/|\b10\.\d{4,9}\/)\S*[/\-_?=&#~:%]$/i;

/**
 * Two columns at the target's height: text on both sides of the middle and no run crossing it.
 * (pdf.js splits lines at font changes, so runs starting right of the middle prove nothing alone.)
 */
function isTwoColumn(items: TextItemLite[], top: number, half: number): boolean {
  const band = items.filter((i) => i.str.trim() !== "" && i.y <= top + 20 && i.y >= top - 150);
  const crosses = band.some((i) => i.x < half - 10 && i.x + i.w > half + 10);
  return !crosses && band.some((i) => i.x + i.w <= half) && band.some((i) => i.x >= half);
}

/**
 * Text of the reference entry that starts at (left, top) — the destination of a citation link.
 * Keeps to the entry's column, starts at the first line at or below `top`, and stops at a large
 * gap, the next numbered entry, an unindented line after indented continuations, or 14 lines.
 */
export function extractEntry(items: TextItemLite[], left: number, top: number, pageWidth: number): string {
  const half = pageWidth / 2;
  const twoColumns = left < half - 20 && isTwoColumn(items, top, half);
  const colStart = left - 15;
  const colEnd = twoColumns ? half : pageWidth;
  const lines = groupLines(items.filter((i) => i.x >= colStart && i.x < colEnd && i.str.trim() !== ""));

  const startIndex = lines.findIndex((l) => l.y <= top + 2);
  if (startIndex < 0) return "";
  const start = lines[startIndex]!;
  const heights = lines.map((l) => l.h).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] ?? start.h;

  const taken = [start];
  let indented = false;
  for (let i = startIndex + 1; i < lines.length && taken.length < MAX_LINES; i++) {
    const line = lines[i]!;
    const prev = taken.at(-1)!;
    if (prev.y - line.y > 1.8 * medianHeight) break;
    // "[12]"/"12." start a new entry only at the label column ("2019. Title…" continues one).
    if (line.x <= start.x + 2 && (/^\[\d+\]/.test(line.text) || /^\d{1,3}\.\s/.test(line.text))) break;
    if (indented && line.x <= start.x + 2) break;
    if (line.x > start.x + 5) indented = true;
    taken.push(line);
  }

  return joinLines(taken);
}

/** An entry's lines as one string: a broken URL or hyphenated word is rejoined, other line breaks become a space. */
export function joinLines(lines: Array<{ text: string }>): string {
  let text = "";
  for (const line of lines) {
    if (!text) text = line.text;
    else if (URL_CUT.test(text)) text += line.text; // https://doi.org/10.18653/v1/ + N19-1423
    else if (text.endsWith("-") && /^[a-z]/.test(line.text)) text = text.slice(0, -1) + line.text; // recog- + nition
    else if (text.endsWith("-")) text += line.text; // BERT- + Large keeps its hyphen
    else text += " " + line.text;
  }
  return text.replace(/\s+/g, " ").trim();
}
