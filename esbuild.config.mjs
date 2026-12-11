import esbuild from "esbuild";
import { appendFileSync, writeFileSync } from "node:fs";
import { builtinModules } from "node:module";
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

// Obsidian's guidelines ask plugins to load Node's modules with a dynamic import(), but Obsidian's renderer can only
// require() them: a native import("fs") fails to resolve. So an import() of a Node module is bundled as a small module
// whose require() runs when the import() does. Every other import() stays native (pdf.js loads its worker that way).
const nodeImportPlugin = {
  name: "node-import",
  setup(build) {
    const builtins = new Set(builtinModules);
    build.onResolve({ filter: /^[a-z_:/]+$/ }, (args) =>
      args.kind === "dynamic-import" && builtins.has(args.path.replace(/^node:/, ""))
        ? { path: args.path, namespace: "node-import" }
        : undefined,
    );
    build.onLoad({ filter: /.*/, namespace: "node-import" }, (args) => ({
      contents: `module.exports = require(${JSON.stringify(args.path)});`,
      loader: "js",
    }));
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
  plugins: [rawPlugin, nodeImportPlugin],
  outfile: "main.js",
  banner: { js: "/*! Paper+ (MIT). Bundles third-party code, including pdf.js (Apache-2.0); their licenses are at the end of this file. */" },
  metafile: prod,
});

if (once) {
  const result = await context.rebuild();
  await context.dispose();
  // The production build lists the packages it bundled, with their licenses, in the repository and in main.js.
  if (prod && result.metafile) {
    const notices = renderNotices(collectNotices(Object.keys(result.metafile.inputs)));
    writeFileSync("THIRD_PARTY_NOTICES.md", notices);
    appendFileSync("main.js", noticesComment(notices));
  }
} else {
  await context.watch();
}
