import esbuild from "esbuild";
import { builtinModules } from "node:module";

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
  plugins: [rawPlugin],
  outfile: "main.js",
  banner: { js: "/*! Paper Plus (MIT). Bundles third-party code, including pdf.js (Apache-2.0); see THIRD_PARTY_NOTICES.md in the plugin's repository. */" },
  metafile: prod,
});

if (once) {
  const result = await context.rebuild();
  await context.dispose();
  // The production build records its inputs, from which scripts/notices.ts lists the bundled packages.
  if (prod && result.metafile) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir("build", { recursive: true });
    await writeFile("build/meta.json", JSON.stringify(result.metafile));
  }
} else {
  await context.watch();
}
