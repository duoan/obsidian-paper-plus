// Run by `npm version <x.y.z>` (the "version" script): copies the new package.json version into
// manifest.json and records which Obsidian version it needs in versions.json, which Obsidian reads
// to offer older app versions the last release they can run.
import { readFileSync, writeFileSync } from "node:fs";

type Json = Record<string, unknown>;

export function bumpVersion(manifest: Json, versions: Record<string, unknown>, version: string): { manifest: Json; versions: Record<string, unknown> } {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Obsidian plugin versions must be x.y.z, got "${version}".`);
  return { manifest: { ...manifest, version }, versions: { ...versions, [version]: manifest.minAppVersion } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const version = process.env.npm_package_version ?? process.argv[2] ?? "";
  const read = (f: string) => JSON.parse(readFileSync(f, "utf8")) as Json;
  const out = bumpVersion(read("manifest.json"), read("versions.json"), version);
  writeFileSync("manifest.json", JSON.stringify(out.manifest, null, 2) + "\n");
  writeFileSync("versions.json", JSON.stringify(out.versions, null, 2) + "\n");
  console.log(`manifest.json and versions.json: ${version}`);
}
