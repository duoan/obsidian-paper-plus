// The licenses of every package bundled into main.js, found from the production build's esbuild
// metafile. esbuild.config.mjs writes them to THIRD_PARTY_NOTICES.md and appends them to main.js,
// since Obsidian installs only main.js, manifest.json and styles.css.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface Notice {
  name: string;
  version: string;
  license: string;
  text: string;
}

/** The package directory an esbuild input path belongs to (the innermost node_modules), or null for our sources. */
export function packageDir(input: string): string | null {
  const path = input.replace(/^[a-z-]+:/, "");
  const at = path.lastIndexOf("node_modules/");
  if (at < 0) return null;
  const rest = path.slice(at + "node_modules/".length).split("/");
  const name = rest[0]?.startsWith("@") ? rest.slice(0, 2).join("/") : rest[0];
  return name ? path.slice(0, at) + "node_modules/" + name : null;
}

function licenseText(dir: string): string {
  const files = existsSync(dir) ? readdirSync(dir) : [];
  const pick = files.filter((f) => /^(licen[sc]e|notice|copying)(\.(md|txt))?$/i.test(f)).sort();
  return pick.map((f) => readFileSync(join(dir, f), "utf8").trim()).join("\n\n");
}

/** One notice per bundled package, sorted by name. */
export function collectNotices(inputs: string[], root = "."): Notice[] {
  const dirs = new Set(inputs.map(packageDir).filter((d): d is string => d !== null));
  const byName = new Map<string, Notice>();
  for (const dir of dirs) {
    const abs = dir.startsWith("/") ? dir : join(root, dir);
    const pkgPath = join(abs, "package.json");
    if (!existsSync(pkgPath)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { name?: string; version?: string; license?: unknown };
    if (!pkg.name || byName.has(pkg.name)) continue;
    const license = typeof pkg.license === "string" ? pkg.license : "see text";
    byName.set(pkg.name, { name: pkg.name, version: pkg.version ?? "", license, text: licenseText(abs) });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function renderNotices(notices: Notice[]): string {
  const head = [
    "# Third-party notices",
    "",
    "Paper Plus's `main.js` bundles the following packages. Their licenses follow.",
    "",
    ...notices.map((n) => `- ${n.name} ${n.version} (${n.license})`),
    "",
  ];
  const body = notices.flatMap((n) => [`## ${n.name} ${n.version}`, "", `License: ${n.license}`, "", "```text", n.text.replace(/\r\n?/g, "\n") || `The package ships no license file. Its package.json declares ${n.license}: https://spdx.org/licenses/${n.license}.html`, "```", ""]);
  return [...head, ...body].join("\n");
}

// The notices as one comment that minifiers keep (it opens with "/*!"); a comment closer inside a
// license text is escaped so it can't end the comment early.
export function noticesComment(markdown: string): string {
  return `/*!\n${markdown.replaceAll("*/", "*\\/")}\n*/\n`;
}
