// Paper+ also runs on iPad, where there is no Node: main.js must not load, or name, a Node or Electron module.

/** Node module names that are never web words: main.js names none of them, loaded or not. */
const NODE_ONLY_NAMES = /(["'`])(?:node:[a-z_/]+|fs|fs\/promises|child_process|worker_threads|readline)\1/g;

/**
 * Each place `code` loads, can load, or names a Node built-in (or Electron): any getBuiltinModule (pdf.js calls it,
 * pdf-lib probes for it), require/import of a builtin or a node: module, `from "node:…"`, and a quoted Node-only
 * name anywhere (the Anthropic SDK's stubs name them; a scan can't tell a stub from a load). Names that are also
 * web words ("path", "url", "crypto" …) count only when loaded. Returned with a little context, in order.
 */
export function nodeModuleUses(code: string, builtins: readonly string[]): string[] {
  const names = new Set([...builtins, "electron"]);
  const isNode = (name: string): boolean => name.startsWith("node:") || names.has(name);
  const found: Array<{ at: number; end: number }> = [];
  const add = (at: number, length: number): void => {
    found.push({ at, end: at + length });
  };
  for (const m of code.matchAll(/getBuiltinModule(?:\??\.?\s*\(\s*(["'])[^"']*\1\s*\))?/g)) add(m.index, m[0].length);
  for (const m of code.matchAll(/(?<![`'"])\b(?:require|import)\s*\(\s*(["'])([^"']+)\1\s*\)/g)) if (isNode(m[2] ?? "")) add(m.index, m[0].length);
  for (const m of code.matchAll(/\bfrom\s*(["'])node:[^"']+\1/g)) add(m.index, m[0].length);
  for (const m of code.matchAll(NODE_ONLY_NAMES)) add(m.index, m[0].length);
  found.sort((a, b) => a.at - b.at);
  // One report per place: `require("fs")` is a load and a name.
  const places = found.filter((f, i) => i === 0 || f.at >= (found[i - 1]?.end ?? 0));
  return places.map((f) => code.slice(Math.max(0, f.at - 30), f.end + 30));
}

const SDK_NEUTRAL = /[\\/]@anthropic-ai[\\/]sdk[\\/]internal[\\/]builtins[\\/]neutral\.mjs$/;
const SDK_STUBS = /[\\/]@anthropic-ai[\\/]sdk[\\/]internal[\\/]node\.browser\.mjs$/;

/**
 * A bundled package file with its Node module names taken out, or undefined when it has none. A fixed rewrite, so
 * builds stay reproducible:
 * - `process.getBuiltinModule("fs")` (pdf.js's Node-only branches, never taken in Obsidian) becomes code that
 *   throws, naming nothing;
 * - any other getBuiltinModule becomes a property no runtime has, so a probe for it (pdf-lib's optional Node
 *   crypto) takes its other path;
 * - the Anthropic SDK's browser build: its module table becomes its throwing stubs, named "Node"; its message
 *   "`import('node:buffer').File`" becomes "Node's `File`".
 * nodeModuleUses on the built main.js catches anything this misses after a package update.
 */
export function stripNodeNames(path: string, source: string): string | undefined {
  if (SDK_NEUTRAL.test(path)) return 'export * from "../node.browser.mjs";\n';
  let out = source;
  if (SDK_STUBS.test(path)) out = out.replace(/\bunavailable\((["'])[a-z_]+\1\)/g, 'unavailable("Node")');
  out = out.replace(/(?:globalThis\.)?process\.getBuiltinModule\(\s*(["'])[^"']*\1\s*\)/g, '(() => { throw new Error("Paper+: Node-only code") })()');
  out = out.replaceAll("getBuiltinModule", "ppNoBuiltinModules");
  out = out.replace(/`import\((["'])node:[a-z_/]+\1\)\.(\w+)`/g, "Node's `$2`");
  return out === source ? undefined : out;
}
