import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const vault =
  process.env.PP_VAULT ??
  join(homedir(), "Library/Mobile Documents/iCloud~md~obsidian/Documents/PaperPlusTest");
const target = join(vault, ".obsidian/plugins/paper-plus");
// --mobile: a test build for the iPad. Only the deployed manifest says it isn't desktop-only; the repository's
// manifest.json stays desktop-only until the release that brings iPad support (the directory reads it from main).
const mobile = process.argv.includes("--mobile");
mkdirSync(target, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) {
  if (!existsSync(file)) {
    if (file === "styles.css") continue;
    throw new Error(`missing build output: ${file}`);
  }
  if (file === "manifest.json" && mobile) {
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(join(target, file), `${JSON.stringify({ ...manifest, isDesktopOnly: false }, null, 2)}\n`);
  } else copyFileSync(file, join(target, file));
}
console.log(`deployed to ${target}${mobile ? " (iPad test build: isDesktopOnly false)" : ""}`);
