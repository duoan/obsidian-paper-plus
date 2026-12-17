import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Where to install the build: the vault you test in. There's no default, so a deploy never lands in a vault by chance.
const vault = process.env.PP_VAULT;
if (!vault) {
  console.error("Set PP_VAULT to the folder of the vault to deploy into, e.g. PP_VAULT=\"$HOME/…/My test vault\" npm run deploy");
  process.exit(1);
}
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
