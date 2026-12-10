/** A text run on a page, in PDF user space (y grows upwards; x/y is the baseline start). */
export interface TextItemLite {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Convert pdf.js `getTextContent()` output (skipping marked-content entries). */
export function toItems(content: { items: Array<{ str: string; transform: number[]; width: number; height: number } | object> }): TextItemLite[] {
  const out: TextItemLite[] = [];
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const [, , c = 0, d = 0, e = 0, f = 0] = item.transform;
    out.push({ str: item.str, x: e, y: f, w: item.width, h: item.height || Math.hypot(c, d) });
  }
  return out;
}

export interface TextLine {
  items: TextItemLite[];
  /** Baseline of the line's first item. */
  y: number;
  /** Left edge of the line. */
  x: number;
  /** Tallest item's height. */
  h: number;
  text: string;
}

/** Group items into lines (baselines within half a line height), top to bottom, items left to right. */
export function groupLines(items: TextItemLite[]): TextLine[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: TextItemLite[][] = [];
  for (const item of sorted) {
    const current = groups.at(-1);
    const anchor = current?.[0];
    if (current && anchor && Math.abs(anchor.y - item.y) < 0.5 * Math.max(anchor.h, item.h)) current.push(item);
    else groups.push([item]);
  }
  return groups.map((group) => {
    const row = group.sort((a, b) => a.x - b.x);
    return {
      items: row,
      y: group[0]!.y,
      x: row[0]!.x,
      h: Math.max(...row.map((i) => i.h)),
      text: joinItems(row),
    };
  });
}

/** Join a line's items, inserting a space where there is a visible gap and no whitespace already. */
function joinItems(row: TextItemLite[]): string {
  let text = "";
  let prev: TextItemLite | null = null;
  for (const item of row) {
    if (prev) {
      const gap = item.x - (prev.x + prev.w);
      const hasSpace = /\s$/.test(text) || /^\s/.test(item.str);
      if (!hasSpace && gap > 0.1 * Math.max(prev.h, item.h)) text += " ";
    }
    text += item.str;
    prev = item;
  }
  return text.replace(/\s+/g, " ").trim();
}
