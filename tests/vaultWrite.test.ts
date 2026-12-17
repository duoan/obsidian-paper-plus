import { expect, test } from "vitest";
import { writeFile, type VaultOps } from "../src/store/vaultWrite";

/**
 * A vault that behaves like Obsidian's: createFolder and create throw "already exists" when something is at the path.
 * `meanwhile(path, fn)` runs fn once, right after a check of `path` answers: another save getting there first.
 */
function vault() {
  const folders = new Set(["Papers", "Papers/_data"]);
  const files = new Map<string, string>();
  const others = new Map<string, () => void>();
  const ops: VaultOps = {
    hasFile: (p) => files.has(p),
    exists: (p) => {
      const there = folders.has(p) || files.has(p);
      const other = others.get(p);
      others.delete(p);
      other?.();
      return Promise.resolve(there);
    },
    createFolder: (p) => {
      if (folders.has(p) || files.has(p)) return Promise.reject(new Error("Folder already exists."));
      folders.add(p);
      return Promise.resolve();
    },
    create: (p, data) => {
      if (folders.has(p) || files.has(p)) return Promise.reject(new Error("File already exists."));
      files.set(p, data);
      return Promise.resolve();
    },
    modify: (p, data) => {
      if (!files.has(p)) return Promise.reject(new Error("ENOENT"));
      files.set(p, data);
      return Promise.resolve();
    },
    read: (p) => (files.has(p) ? Promise.resolve(files.get(p)!) : Promise.reject(new Error("ENOENT"))),
  };
  return { ops, folders, files, meanwhile: (path: string, fn: () => void) => others.set(path, fn) };
}

const FOLDER = "Papers/_data/k";
const OWN = `${FOLDER}/annotations.mac-aaaa.md`;

test("a paper's folder made by another save between our check and our create isn't a failure", async () => {
  const v = vault();
  v.meanwhile(FOLDER, () => v.folders.add(FOLDER)); // e.g. the paper's ink, saved at the same moment
  await writeFile(v.ops, OWN, "ours");
  expect(v.files.get(OWN)).toBe("ours");
});

test("a file found on disk only when we create it is never overwritten unread: without a merge the write fails", async () => {
  const v = vault();
  v.folders.add(FOLDER);
  v.meanwhile(FOLDER, () => v.files.set(OWN, "theirs")); // e.g. iCloud putting the file back, not yet listed
  await expect(writeFile(v.ops, OWN, "ours")).rejects.toThrow("File already exists.");
  expect(v.files.get(OWN)).toBe("theirs");
});

test("with a merge, a file found on disk when we create it is merged with ours, not a failure", async () => {
  const v = vault();
  v.folders.add(FOLDER);
  v.meanwhile(FOLDER, () => v.files.set(OWN, "theirs"));
  await writeFile(v.ops, OWN, "ours", (existing) => `${existing}+ours`);
  expect(v.files.get(OWN)).toBe("theirs+ours");
});

test("a write that really fails still fails", async () => {
  const v = vault();
  const full: VaultOps = { ...v.ops, create: () => Promise.reject(new Error("disk full")) };
  await expect(writeFile(full, OWN, "ours")).rejects.toThrow("disk full");
  expect(v.files.has(OWN)).toBe(false);
});

test("a folder that really can't be made still fails the write", async () => {
  const v = vault();
  const denied: VaultOps = { ...v.ops, createFolder: () => Promise.reject(new Error("permission denied")) };
  await expect(writeFile(denied, OWN, "ours")).rejects.toThrow("permission denied");
});

test("a file the vault already lists is replaced, without creating anything", async () => {
  const v = vault();
  v.folders.add(FOLDER);
  v.files.set(OWN, "older");
  const created: string[] = [];
  await writeFile({ ...v.ops, create: (p, d) => (created.push(p), v.ops.create(p, d)), createFolder: (p) => (created.push(p), v.ops.createFolder(p)) }, OWN, "ours");
  expect(v.files.get(OWN)).toBe("ours");
  expect(created).toEqual([]);
});
