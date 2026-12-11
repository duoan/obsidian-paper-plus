/** Every global our copy of pdf.js writes while it evaluates (pdf.mjs, pdf_viewer.mjs). */
export const PDFJS_GLOBALS = ["pdfjsLib", "pdfjsViewer", "_pdfjsTestingUtils"];

/**
 * Run `load` with each `g[key]` temporarily replaced by a plain writable slot, then put every
 * original property back exactly as it was: value, accessor, or absent.
 *
 * pdf.js writes `globalThis.pdfjsLib` (and `pdfjsViewer`, `_pdfjsTestingUtils`) when it evaluates,
 * and its viewer reads `pdfjsLib` right after. Obsidian's own pdf.js uses the same names, and once
 * Obsidian's viewer has loaded it pins `window.pdfjsLib` as an accessor whose setter ignores
 * writes, so a plain save/assign/restore would let our viewer pick up Obsidian's (older) library.
 */
export function withGlobalRestored<T>(
  keys: string | string[],
  load: () => T,
  g: Record<string, unknown> = window as unknown as Record<string, unknown>,
): T {
  const restore = takeGlobals(keys, g);
  try {
    return load();
  } finally {
    restore();
  }
}

/**
 * The two halves of withGlobalRestored, for code that loads between them by static imports: replace each `g[key]`
 * by a plain writable slot now, and return the function that puts every original property back as it was.
 */
export function takeGlobals(
  keys: string | string[],
  g: Record<string, unknown> = window as unknown as Record<string, unknown>,
): () => void {
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const key of typeof keys === "string" ? [keys] : keys) {
    const original = Object.getOwnPropertyDescriptor(g, key);
    if (original && !original.configurable) continue; // can't be swapped out; nothing better to do
    originals.set(key, original);
    delete g[key];
  }
  return () => {
    for (const [key, original] of originals) {
      if (original) Object.defineProperty(g, key, original);
      else delete g[key];
    }
  };
}
