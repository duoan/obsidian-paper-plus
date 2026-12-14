/**
 * Built-ins our pdf.js calls without checking for them, filled in where the runtime lacks them (an older WebKit,
 * e.g. on an iPad not on the latest iPadOS). Each follows the standard and is only added when missing, so a
 * runtime that has the real one keeps it. Returns the names it added.
 *
 * Self-contained on purpose: its source text (BUILTINS_SOURCE) also runs at the top of the pdf.js worker, a
 * separate global, so it must not use anything from outside its own body.
 */
export function installBuiltins(g: typeof globalThis): string[] {
  const installed: string[] = [];
  const put = (owner: object, name: string, label: string, value: (...args: never[]) => unknown): void => {
    if (typeof (owner as Record<string, unknown>)[name] === "function") return;
    Object.defineProperty(owner, name, { value, writable: true, configurable: true, enumerable: false });
    installed.push(label);
  };

  type AnyMap = Map<unknown, unknown>;
  put(g.Map.prototype, "getOrInsert", "Map.prototype.getOrInsert", function (this: AnyMap, key: unknown, value: unknown) {
    if (this.has(key)) return this.get(key);
    this.set(key, value);
    return value;
  });
  put(g.Map.prototype, "getOrInsertComputed", "Map.prototype.getOrInsertComputed", function (this: AnyMap, key: unknown, callback: unknown) {
    if (typeof callback !== "function") throw new TypeError("Map.prototype.getOrInsertComputed: callback is not a function");
    if (this.has(key)) return this.get(key);
    const value: unknown = (callback as (k: unknown) => unknown)(key);
    this.set(key, value);
    return value;
  });

  type Ctor = new (executor: (resolve: (v: unknown) => void, reject: (e: unknown) => void) => void) => Promise<unknown>;
  put(g.Promise, "try", "Promise.try", function (this: Ctor, fn: (...a: unknown[]) => unknown, ...args: unknown[]) {
    return new this((resolve, reject) => {
      try {
        resolve(fn(...args));
      } catch (e) {
        reject(e);
      }
    });
  });
  put(g.Promise, "withResolvers", "Promise.withResolvers", function (this: Ctor) {
    let resolve: ((v: unknown) => void) | undefined;
    let reject: ((e: unknown) => void) | undefined;
    const promise = new this((a, b) => {
      resolve = a;
      reject = b;
    });
    return { promise, resolve, reject };
  });

  // ES2025 RegExp.escape: a leading letter or digit, punctuators, white space, line terminators and lone
  // surrogates as \x or \u escapes; syntax characters and "/" with a backslash; control characters as \t, \n …
  put(g.RegExp, "escape", "RegExp.escape", function (s: unknown) {
    if (typeof s !== "string") throw new TypeError("RegExp.escape: argument is not a string");
    const hex = (n: number, width: number): string => n.toString(16).padStart(width, "0");
    const controls: Record<string, string> = { "\t": "t", "\n": "n", "\v": "v", "\f": "f", "\r": "r" };
    let out = "";
    for (const ch of s) {
      const c = ch.codePointAt(0) ?? 0;
      if (out === "" && /^[0-9A-Za-z]$/.test(ch)) out += `\\x${hex(c, 2)}`;
      else if ("^$\\.*+?()[]{}|/".includes(ch)) out += `\\${ch}`;
      else if (ch in controls) out += `\\${controls[ch]}`;
      else if (",-=<>#&!%:;@~'`\"".includes(ch) || /^\s$/.test(ch) || (c >= 0xd800 && c <= 0xdfff)) {
        if (c <= 0xff) out += `\\x${hex(c, 2)}`;
        else for (let i = 0; i < ch.length; i++) out += `\\u${hex(ch.charCodeAt(i), 4)}`;
      } else out += ch;
    }
    return out;
  });

  return installed;
}

/** installBuiltins as a script for another global: prepended to the pdf.js worker. */
export const BUILTINS_SOURCE = `(${installBuiltins.toString()})(globalThis);\n`;
