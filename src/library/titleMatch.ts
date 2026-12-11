/** Small words a title may gain or lose without becoming another title. ("not" is deliberately absent.) */
const SMALL = new Set(["a", "an", "the", "of", "for", "and", "in", "on", "to", "with", "by", "at"]);

function words(title: string): string[] {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !SMALL.has(w));
}

/**
 * Whether two titles name the same paper: the same words in the same order, ignoring case, punctuation, accents
 * and small words. Used to accept Semantic Scholar's best title match only when it really is the PDF's title.
 */
export function sameTitle(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  return x.length > 0 && x.length === y.length && x.every((w, i) => w === y[i]);
}

/** A piece of page-1 text: its string and font height, and where it sits when known (PDF units, y up). */
export interface TitleItem {
  str: string;
  h: number;
  x?: number;
  y?: number;
  w?: number;
}

/**
 * A PDF's title as printed on page 1: the text in its largest font, in reading order. A size whose text is too short
 * to be a title (a logo, a drop cap) gives way to the next size. A small-caps title, whose initials are the largest
 * text and the rest of each word one size down, is read whole. Only a guess: use it to ask Semantic Scholar, and
 * accept the answer only when `sameTitle` agrees.
 */
export function firstPageTitle(items: TitleItem[]): string | null {
  const usable = items.filter((i) => i.str.trim() && i.h > 0);
  const sizes = [...new Set(usable.map((i) => Math.round(i.h * 2) / 2))].sort((a, b) => b - a);
  const near = (i: TitleItem, size: number): boolean => Math.abs(i.h - size) <= Math.max(0.6, size * 0.04);
  for (const [k, size] of sizes.slice(0, 3).entries()) {
    let picked = usable.filter((i) => near(i, size));
    let text = joinItems(picked);
    if (mostlyInitials(text)) {
      const smaller = sizes[k + 1];
      const sameLine = (i: TitleItem): boolean => picked.some((b) => i.y !== undefined && b.y !== undefined && Math.abs(i.y - b.y) <= size * 0.5);
      picked = usable.filter((i) => near(i, size) || (smaller !== undefined && near(i, smaller) && sameLine(i)));
      text = joinItems(picked);
      if (mostlyInitials(text)) return null;
    }
    if (text.length > 300) return null;
    if (text.length >= 10 && text.includes(" ")) return text;
  }
  return null;
}

/** Text items joined in order: with no space where one piece runs straight on from the last on the same line. */
function joinItems(items: TitleItem[]): string {
  let out = "";
  let prev: TitleItem | null = null;
  for (const item of items) {
    const str = item.str.trim();
    if (prev && !runsOn(prev, item)) out += " ";
    out += str;
    prev = item;
  }
  return out.replace(/\s+/g, " ").trim();
}

function runsOn(prev: TitleItem, next: TitleItem): boolean {
  if (/\s$/.test(prev.str) || /^\s/.test(next.str)) return false;
  if (prev.x === undefined || prev.w === undefined || prev.y === undefined || next.x === undefined || next.y === undefined) return false;
  const h = Math.min(prev.h, next.h);
  return Math.abs(prev.y - next.y) <= h * 0.5 && Math.abs(next.x - (prev.x + prev.w)) < h * 0.15;
}

/** Text made mostly of lone capitals: the initials of a small-caps title. */
function mostlyInitials(text: string): boolean {
  const words = text.split(" ");
  return words.length >= 3 && words.filter((w) => /^\p{Lu}$/u.test(w)).length / words.length > 0.5;
}
