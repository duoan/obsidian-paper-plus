import esbuild from "esbuild";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { builtinModules } from "node:module";
import { nodeModuleUses } from "./scripts/nodeFree.ts";
import { collectNotices, noticesComment, renderNotices } from "./scripts/notices.ts";

const mode = process.argv[2]; // "production" | "development-once" | undefined (watch)
const prod = mode === "production";
const once = prod || mode === "development-once";

// `import x from "path?raw"` → the file's text as a string (used for the pdf.js worker).
const rawPlugin = {
  name: "raw",
  setup(build) {
    build.onResolve({ filter: /\?raw$/ }, async (args) => {
      const r = await build.resolve(args.path.slice(0, -4), { resolveDir: args.resolveDir, kind: args.kind });
      return { path: r.path, namespace: "raw" };
    });
    build.onLoad({ filter: /.*/, namespace: "raw" }, async (args) => ({
      contents: await (await import("node:fs/promises")).readFile(args.path, "utf8"),
      loader: "text",
    }));
  },
};

// Node's process.getBuiltinModule loads fs, crypto … at run time. Paper+ also runs on iPad, so in bundled packages
// it becomes a property no runtime has: code that probes for it takes its other path (pdf-lib's pure-JS crypto), and
// pdf.js's Node-only branches, never taken in Obsidian, could only throw. A fixed rename: the build stays reproducible.
const noBuiltinModulePlugin = {
  name: "no-builtin-module",
  setup(build) {
    build.onLoad({ filter: /[\\/]node_modules[\\/].*\.[cm]?js$/ }, async (args) => {
      const text = await readFile(args.path, "utf8");
      if (!text.includes("getBuiltinModule")) return undefined;
      return { contents: text.replaceAll("getBuiltinModule", "ppNoBuiltinModules"), loader: "js" };
    });
  },
};

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtinModules],
  format: "cjs",
  target: "es2022",
  platform: "browser",
  logLevel: "info",
  sourcemap: once ? false : "inline",
  treeShaking: true,
  minify: prod,
  define: { "process.env.NODE_ENV": JSON.stringify(prod ? "production" : "development") },
  plugins: [rawPlugin, noBuiltinModulePlugin],
  outfile: "main.js",
  banner: { js: "/*! Paper+ (MIT). Bundles third-party code, including pdf.js (Apache-2.0); their licenses are at the end of this file. */" },
  metafile: prod,
});

if (once) {
  const result = await context.rebuild();
  await context.dispose();
  // Paper+ also runs on iPad: main.js must not load Node or Electron modules (see scripts/nodeFree.ts).
  const uses = nodeModuleUses(readFileSync("main.js", "utf8"), builtinModules);
  if (uses.length) {
    const message = `main.js loads Node or Electron modules, which the iPad doesn't have:\n${uses.map((u) => `  … ${u} …`).join("\n")}`;
    if (prod) throw new Error(message);
    console.warn(message);
  }
  // The production build lists the packages it bundled, with their licenses, in the repository and in main.js.
  if (prod && result.metafile) {
    const notices = renderNotices(collectNotices(Object.keys(result.metafile.inputs)));
    writeFileSync("THIRD_PARTY_NOTICES.md", notices);
    appendFileSync("main.js", noticesComment(notices));
  }
} else {
  await context.watch();
}
