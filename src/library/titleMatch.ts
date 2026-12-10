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
