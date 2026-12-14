import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { runInNewContext } from "node:vm";
import { nodeModuleUses, stripNodeNames } from "../scripts/nodeFree";

const BUILTINS = ["fs", "fs/promises", "child_process", "os", "path", "module", "stream", "url"];

test("finds code that loads a Node or Electron module", () => {
  for (const bad of ['process.getBuiltinModule("fs")', 'require("child_process")', "require('node:fs')", 'import("os")', 'require("electron")', 'import x from "node:path"', 'a=require( "fs/promises" )', 'globalThis.process?.getBuiltinModule?.("crypto")', "(_a=globalThis.process)==null?void 0:_a.getBuiltinModule"]) {
    expect(nodeModuleUses(bad, BUILTINS), bad).toHaveLength(1);
  }
});

test("a Node-only module name is reported wherever it's quoted: main.js names none", () => {
  for (const bad of ['Yi("child_process")', 'const s = "fs/promises"', "x('readline')", 'k("worker_threads")', '"or set `globalThis.File` to `import(\'node:buffer\').File`."']) {
    expect(nodeModuleUses(bad, BUILTINS), bad).toHaveLength(1);
  }
  expect(nodeModuleUses('require("child_process")', BUILTINS)).toHaveLength(1);
});

test("names that are also web words are reported only when loaded; other modules never", () => {
  for (const ok of ['require("obsidian")', 'import("./worker.mjs")', 'require("pathological")', "osmosis(1)", 'createElementNS(ns, "path")', 'css("url")', '"crypto" in window', 'x("stream")', 'o = "os"']) {
    expect(nodeModuleUses(ok, BUILTINS), ok).toEqual([]);
  }
});

test("each use is reported with a little context, for the build error", () => {
  const uses = nodeModuleUses('let a=1;const fs=process.getBuiltinModule("fs");let b=2;require("os")', BUILTINS);
  expect(uses).toHaveLength(2);
  expect(uses[0]).toContain('getBuiltinModule("fs")');
  expect(uses[1]).toContain('require("os")');
});

test("stripNodeNames: pdf.js's Node-only calls throw instead, nameless; a probe for getBuiltinModule finds nothing", () => {
  const pdfjs = 'if (isNodeJS) { const fs = process.getBuiltinModule("fs"); const { Readable } = process.getBuiltinModule("stream"); }';
  const out = stripNodeNames("/x/node_modules/pdfjs-dist/legacy/build/pdf.mjs", pdfjs) ?? "";
  expect(out).not.toMatch(/getBuiltinModule|"fs"|"stream"/);
  expect(() => void runInNewContext(out, { isNodeJS: false })).not.toThrow();
  expect(() => void runInNewContext(out, { isNodeJS: true })).toThrow(/Node-only/);
  const probe = "globalThis.process?.getBuiltinModule?.call(globalThis.process, 'crypto');";
  const node = { process: { getBuiltinModule: () => "Node's crypto" } };
  expect(runInNewContext(probe, node)).toBe("Node's crypto");
  expect(runInNewContext(stripNodeNames("/x/node_modules/@cantoo/pdf-lib/es/core/crypto.js", probe) ?? "", node)).toBeUndefined();
  expect(stripNodeNames("/x/node_modules/other/index.js", "const a = 1;")).toBeUndefined();
});

test("stripNodeNames on the real packages: what's bundled names no Node-only module", () => {
  const files = [
    "pdfjs-dist/legacy/build/pdf.mjs",
    "pdfjs-dist/legacy/web/pdf_viewer.mjs",
    "@cantoo/pdf-lib/es/core/crypto.js",
    "@anthropic-ai/sdk/internal/builtins/neutral.mjs",
    "@anthropic-ai/sdk/internal/node.browser.mjs",
    "@anthropic-ai/sdk/internal/uploads.mjs",
  ];
  for (const file of files) {
    const path = `${process.cwd()}/node_modules/${file}`;
    const source = readFileSync(path, "utf8");
    const out = stripNodeNames(path, source) ?? source;
    expect(nodeModuleUses(out, builtinModules), file).toEqual([]);
  }
  const neutral = stripNodeNames(`${process.cwd()}/node_modules/@anthropic-ai/sdk/internal/builtins/neutral.mjs`, "");
  expect(neutral).toBe('export * from "../node.browser.mjs";\n');
});
