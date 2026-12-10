/**
 * Run `load` and then put `g[key]` back exactly as it was (deleting it if it was absent).
 * pdf.js writes `globalThis.pdfjsLib` when it evaluates (globalThis is the main `window` here);
 * Obsidian's own pdf.js reads the same name.
 */
export function withGlobalRestored<T>(
  key: string,
  load: () => T,
  g: Record<string, unknown> = window as unknown as Record<string, unknown>,
): T {
  const had = Object.prototype.hasOwnProperty.call(g, key);
  const prev = g[key];
  try {
    return load();
  } finally {
    if (had) g[key] = prev;
    else delete g[key];
  }
}
