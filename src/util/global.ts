/**
 * Run `load` with `g[key]` temporarily replaced by a plain writable slot, then put the original
 * property back exactly as it was: value, accessor, or absent.
 *
 * pdf.js writes `globalThis.pdfjsLib` when it evaluates and its viewer reads it right after.
 * Obsidian's own pdf.js reads the same name, and once Obsidian's viewer has loaded it pins
 * `window.pdfjsLib` as an accessor whose setter ignores writes, so a plain save/assign/restore
 * would let our viewer pick up Obsidian's (older) library.
 */
export function withGlobalRestored<T>(
  key: string,
  load: () => T,
  g: Record<string, unknown> = window as unknown as Record<string, unknown>,
): T {
  const original = Object.getOwnPropertyDescriptor(g, key);
  if (original && !original.configurable) return load(); // can't be swapped out; nothing better to do
  delete g[key];
  try {
    return load();
  } finally {
    if (original) Object.defineProperty(g, key, original);
    else delete g[key];
  }
}
