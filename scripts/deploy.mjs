import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const vault =
  process.env.PP_VAULT ??
  join(homedir(), "Library/Mobile Documents/iCloud~md~obsidian/Documents/PaperPlusTest");
const target = join(vault, ".obsidian/plugins/paper-plus");
mkdirSync(target, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) {
  if (!existsSync(file)) {
    if (file === "styles.css") continue;
    throw new Error(`missing build output: ${file}`);
  }
  copyFileSync(file, join(target, file));
}
console.log(`deployed to ${target}`);
