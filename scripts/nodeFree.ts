// Paper+ also runs on iPad, where there is no Node: the build fails if main.js loads a Node or Electron module.

/**
 * Each place `code` loads, or can load, a Node built-in (or Electron): any getBuiltinModule (pdf.js calls it, pdf-lib
 * probes for it), require/import of a builtin or a node: module, or `from "node:…"`. A module name in any other
 * string isn't a load (the Anthropic SDK's browser build names them in stubs that only throw), nor is code quoted
 * in message text, like "`import('node:buffer')`". Returned with a little context, in order.
 */
export function nodeModuleUses(code: string, builtins: readonly string[]): string[] {
  const names = new Set([...builtins, "electron"]);
  const isNode = (name: string): boolean => name.startsWith("node:") || names.has(name);
  const found: Array<{ at: number; text: string }> = [];
  const add = (at: number, length: number): void => {
    found.push({ at, text: code.slice(Math.max(0, at - 30), at + length + 30) });
  };
  for (const m of code.matchAll(/getBuiltinModule/g)) add(m.index, m[0].length);
  for (const m of code.matchAll(/(?<![`'"])\b(?:require|import)\s*\(\s*(["'])([^"']+)\1\s*\)/g)) if (isNode(m[2] ?? "")) add(m.index, m[0].length);
  for (const m of code.matchAll(/\bfrom\s*(["'])node:[^"']+\1/g)) add(m.index, m[0].length);
  return found.sort((a, b) => a.at - b.at).map((f) => f.text);
}
