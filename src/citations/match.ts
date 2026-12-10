import type { S2Paper } from "./s2";

const STOP_WORDS = new Set(["a", "an", "the", "of", "for", "and", "in", "on", "to", "with", "via", "by", "is", "are"]);

/** Lower-case words without diacritics or stop words. */
export function normalizeTokens(s: string): string[] {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !STOP_WORDS.has(t));
}

/** Share of the title's words that appear in the entry (0 for titles under 3 words: too easy to hit by chance). */
export function titleContainment(title: string, entry: string): number {
  const titleWords = new Set(normalizeTokens(title));
  if (titleWords.size < 3) return 0;
  const entryWords = new Set(normalizeTokens(entry));
  let hits = 0;
  for (const w of titleWords) if (entryWords.has(w)) hits++;
  return hits / titleWords.size;
}

/** The reference whose title the entry clearly contains: score ≥ 0.85 and at least 0.1 ahead of the runner-up. */
export function matchReference(entry: string, refs: S2Paper[]): S2Paper | null {
  let best: S2Paper | null = null;
  let bestScore = 0;
  let second = 0;
  for (const ref of refs) {
    const score = titleContainment(ref.title, entry);
    if (score > bestScore) {
      second = bestScore;
      bestScore = score;
      best = ref;
    } else if (score > second) {
      second = score;
    }
  }
  return best && bestScore >= 0.85 && bestScore - second >= 0.1 ? best : null;
}
