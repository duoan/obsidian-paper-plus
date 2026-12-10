// Bundle pdf.js viewer CSS (plus our own) and scope every rule under .pp-view (see scope.ts).
import esbuild from "esbuild";
import postcss from "postcss";
import prefixer from "postcss-prefix-selector";
import { writeFileSync } from "node:fs";
import { SCOPE, scopeSelector } from "./scope.ts";

const result = await esbuild.build({
  entryPoints: ["src/styles/index.css"],
  bundle: true,
  write: false,
  // An old target forces esbuild to flatten CSS nesting, which the prefixer cannot handle.
  target: ["chrome100", "safari15"],
  loader: { ".svg": "dataurl", ".png": "dataurl", ".gif": "dataurl" },
  logLevel: "warning",
  outfile: "styles.css",
});
const css = result.outputFiles[0].text;

const scoped = await postcss([
  prefixer({
    prefix: SCOPE,
    transform: (prefix, selector) => scopeSelector(selector, prefix),
  }),
]).process(css, { from: undefined });

writeFileSync("styles.css", scoped.css);
console.log(`styles.css: ${scoped.css.length} bytes`);
