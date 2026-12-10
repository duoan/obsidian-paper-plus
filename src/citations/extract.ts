import { groupLines, type TextItemLite } from "./types";

const MAX_LINES = 6;

/**
 * Text of the reference entry that starts at (left, top) — the destination of a citation link.
 * Keeps to the entry's column, starts at the first line at or below `top`, and stops at a large
 * gap, the next numbered entry, an unindented line after indented continuations, or 6 lines.
 */
export function extractEntry(items: TextItemLite[], left: number, top: number, pageWidth: number): string {
  const half = pageWidth / 2;
  const twoColumns = left < half - 20 && items.some((i) => i.x > half);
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
    if (/^\[\d+\]/.test(line.text) || /^\d+\.\s/.test(line.text)) break;
    if (indented && line.x <= start.x + 2) break;
    if (line.x > start.x + 5) indented = true;
    taken.push(line);
  }

  let text = "";
  for (const line of taken) {
    if (!text) text = line.text;
    else if (text.endsWith("-") && /^[a-z]/.test(line.text)) text = text.slice(0, -1) + line.text; // recog- + nition
    else if (text.endsWith("-")) text += line.text; // BERT- + Large keeps its hyphen
    else text += " " + line.text;
  }
  return text.replace(/\s+/g, " ").trim();
}
