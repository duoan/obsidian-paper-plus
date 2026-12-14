import { expect, test } from "vitest";
import { nodeModuleUses } from "../scripts/nodeFree";

const BUILTINS = ["fs", "fs/promises", "child_process", "os", "path", "module", "stream", "url"];

test("finds code that loads a Node or Electron module", () => {
  for (const bad of ['process.getBuiltinModule("fs")', 'require("child_process")', "require('node:fs')", 'import("os")', 'require("electron")', 'import x from "node:path"', 'a=require( "fs/promises" )', 'globalThis.process?.getBuiltinModule?.("crypto")', "(_a=globalThis.process)==null?void 0:_a.getBuiltinModule"]) {
    expect(nodeModuleUses(bad, BUILTINS), bad).toHaveLength(1);
  }
});

test("module names in other strings are not loads (the Anthropic SDK's throwing stubs), nor are other modules", () => {
  for (const ok of ['require("obsidian")', 'Yi("child_process")', 'const s = "fs/promises"', 'import("./worker.mjs")', 'require("pathological")', "osmosis(1)", "\"or set `globalThis.File` to `import('node:buffer').File`.\""]) {
    expect(nodeModuleUses(ok, BUILTINS), ok).toEqual([]);
  }
});

test("each use is reported with a little context, for the build error", () => {
  const uses = nodeModuleUses('let a=1;const fs=process.getBuiltinModule("fs");let b=2;require("os")', BUILTINS);
  expect(uses).toHaveLength(2);
  expect(uses[0]).toContain('getBuiltinModule("fs")');
  expect(uses[1]).toContain('require("os")');
});
