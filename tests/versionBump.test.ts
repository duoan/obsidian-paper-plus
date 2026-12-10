import { expect, test } from "vitest";
import { bumpVersion } from "../scripts/version-bump";

const manifest = { id: "paper-plus", name: "Paper Plus", version: "0.1.0", minAppVersion: "1.11.4", isDesktopOnly: false };

test("bumpVersion: sets the manifest version and records its minAppVersion for that version", () => {
  const out = bumpVersion(manifest, { "0.1.0": "1.11.4" }, "0.2.0");
  expect(out.manifest).toEqual({ ...manifest, version: "0.2.0" });
  expect(out.versions).toEqual({ "0.1.0": "1.11.4", "0.2.0": "1.11.4" });
});

test("bumpVersion: Obsidian accepts only x.y.z versions, so a v prefix or a pre-release is refused", () => {
  expect(() => bumpVersion(manifest, {}, "v0.2.0")).toThrow(/x\.y\.z/);
  expect(() => bumpVersion(manifest, {}, "0.2.0-beta.1")).toThrow(/x\.y\.z/);
});
