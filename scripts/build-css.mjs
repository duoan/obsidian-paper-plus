// Bundle pdf.js viewer CSS (plus our own) and scope every rule under .pp-view,
// so Obsidian's built-in PDF viewer (which also uses pdf.js class names) is untouched.
import esbuild from "esbuild";
import postcss from "postcss";
import prefixer from "postcss-prefix-selector";
import { writeFileSync } from "node:fs";

const SCOPE = ".pp-view";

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
    transform(prefix, selector, prefixedSelector) {
      if (/^\.pp-view(?![\w-])/.test(selector)) return selector;
      // Our modals live outside any view; their rules start with .pp-modal and stay global.
      if (/^\.pp-modal(?![\w-])/.test(selector)) return selector;
      if (selector === ":root" || selector === "html" || selector === "body") return prefix;
      if (/^(:root|html|body)\b/.test(selector)) return prefix + selector.replace(/^(:root|html|body)/, "");
      return prefixedSelector;
    },
  }),
]).process(css, { from: undefined });

writeFileSync("styles.css", scoped.css);
console.log(`styles.css: ${scoped.css.length} bytes`);
