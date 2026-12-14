import vm from "node:vm";
import { expect, test } from "vitest";
import { BUILTINS_SOURCE, installBuiltins } from "../src/reader/builtins";

/** The built-ins as TypeScript's lib doesn't type them yet. */
interface Newer {
  Promise: { try: unknown; withResolvers: <T>() => { promise: Promise<T>; resolve: (v: T) => void } };
  RegExp: { escape: (s: unknown) => string };
}
const newer = (g: typeof globalThis): Newer => g as unknown as Newer;

const NAMES = ["Map.prototype.getOrInsert", "Map.prototype.getOrInsertComputed", "Promise.try", "Promise.withResolvers", "RegExp.escape"];

/** A fresh global object (as in a worker), with the built-ins pdf.js needs deleted, as on an older WebKit. */
function freshGlobal(): { g: typeof globalThis; ctx: vm.Context } {
  const ctx = vm.createContext({});
  vm.runInContext(
    "delete Map.prototype.getOrInsert; delete Map.prototype.getOrInsertComputed; delete Promise.try; delete Promise.withResolvers; delete RegExp.escape;",
    ctx,
  );
  return { g: vm.runInContext("globalThis", ctx) as typeof globalThis, ctx };
}

test("installs each missing built-in, and only those; a built-in that exists is left as it is", () => {
  const { g } = freshGlobal();
  expect(installBuiltins(g).sort()).toEqual(NAMES);
  expect(installBuiltins(g)).toEqual([]);
  expect(Object.keys(g.Map.prototype)).toEqual([]); // non-enumerable, like native methods

  const native = vm.runInContext("globalThis", vm.createContext({})) as typeof globalThis; // Node 24: Promise.try and RegExp.escape are native
  const before = [newer(native).Promise.try, newer(native).RegExp.escape];
  const installed = installBuiltins(native);
  expect(installed).not.toContain("Promise.try");
  expect(installed).not.toContain("RegExp.escape");
  expect([newer(native).Promise.try, newer(native).RegExp.escape]).toEqual(before);
});

test("Map getOrInsert and getOrInsertComputed", () => {
  const { g } = freshGlobal();
  installBuiltins(g);
  const m = new g.Map<string, unknown>([["a", 1]]) as Map<string, unknown> & {
    getOrInsert(k: string, v: unknown): unknown;
    getOrInsertComputed(k: string, f: unknown): unknown;
  };
  expect(m.getOrInsert("a", 2)).toBe(1);
  expect(m.getOrInsert("b", 2)).toBe(2);
  expect(m.get("b")).toBe(2);
  const seen: string[] = [];
  const make = (k: string): string => {
    seen.push(k);
    return `${k}!`;
  };
  expect(m.getOrInsertComputed("c", make)).toBe("c!");
  expect(m.getOrInsertComputed("c", make)).toBe("c!");
  expect(seen).toEqual(["c"]);
  expect(m.get("c")).toBe("c!");
  expect(() => m.getOrInsertComputed("d", 5)).toThrow(TypeError);
  expect(m.has("d")).toBe(false);
});

test("Promise.try and Promise.withResolvers", async () => {
  const { g } = freshGlobal();
  installBuiltins(g);
  const P = g.Promise as unknown as { try<T>(fn: (...a: number[]) => T, ...args: number[]): Promise<T> } & Newer["Promise"];
  await expect(P.try((a, b) => a + b, 1, 2)).resolves.toBe(3);
  let p: Promise<unknown> | undefined;
  expect(() => {
    p = P.try(() => {
      throw new Error("boom");
    });
  }).not.toThrow();
  await expect(p).rejects.toThrow("boom");
  const { promise, resolve } = P.withResolvers<number>();
  resolve(7);
  await expect(promise).resolves.toBe(7);
});

test("RegExp.escape gives what the native one gives", () => {
  const { g } = freshGlobal();
  installBuiltins(g);
  const escape = newer(g).RegExp.escape;
  const native = newer(globalThis).RegExp.escape;
  const cases = ["foo", "a.b", "1,2", " ", "\n\t\v\f\r", "\u2028\u2029\u00a0\ufeff", "\u00e9", "^$\\.*+?()[]{}|/", "-=<>#&!%:;@~'`\"", "\ud800x", "x\udc00", "😀", "", "_x", "Zz9"];
  for (const s of cases) expect(escape(s)).toBe(native(s));
  expect(() => escape(1)).toThrow(TypeError);
});

test("BUILTINS_SOURCE installs them in another global, as the worker runs it", () => {
  const { ctx } = freshGlobal();
  vm.runInContext(BUILTINS_SOURCE, ctx);
  expect(vm.runInContext("[typeof Map.prototype.getOrInsertComputed, typeof Promise.try, typeof RegExp.escape]", ctx)).toEqual(["function", "function", "function"]);
});
