import { normalizePath, TFile, type App } from "obsidian";
import { writeFile, type VaultOps } from "./vaultWrite";

/** The little file access the record store needs; in-memory in tests. */
export interface VaultIO {
  /** Paths of the files directly inside `folder` ([] if it doesn't exist). */
  list(folder: string): Promise<string[]>;
  /** File contents, or null if it doesn't exist. */
  read(path: string): Promise<string | null>;
  /**
   * Create or replace a file, creating parent folders. A file found on disk only when it's created (not yet listed, so
   * never read) isn't overwritten: with `merge` its contents are merged into `data`, without it the write fails.
   */
  write(path: string, data: string, merge?: (existing: string) => string): Promise<void>;
}

function vaultOps(app: App): VaultOps {
  return {
    hasFile: (path) => app.vault.getFileByPath(path) !== null,
    exists: (path) => app.vault.adapter.exists(path),
    createFolder: async (path) => {
      await app.vault.createFolder(path);
    },
    create: async (path, data) => {
      await app.vault.create(path, data);
    },
    modify: async (path, data) => {
      // Not listed yet: written to disk a moment ago by another save, and not yet picked up by the vault.
      const file = app.vault.getFileByPath(path);
      if (file) await app.vault.modify(file, data);
      else await app.vault.adapter.write(path, data);
    },
    read: (path) => {
      const file = app.vault.getFileByPath(path);
      return file ? app.vault.read(file) : app.vault.adapter.read(path);
    },
  };
}

export function obsidianVaultIO(app: App): VaultIO {
  const ops = vaultOps(app);
  return {
    async list(folder) {
      const f = app.vault.getFolderByPath(normalizePath(folder));
      if (f) return f.children.filter((c): c is TFile => c instanceof TFile).map((c) => c.path);
      try {
        return (await app.vault.adapter.list(normalizePath(folder))).files;
      } catch {
        return [];
      }
    },
    async read(path) {
      const file = app.vault.getFileByPath(normalizePath(path));
      if (file) return app.vault.read(file);
      return (await app.vault.adapter.exists(normalizePath(path))) ? app.vault.adapter.read(normalizePath(path)) : null;
    },
    write: (path, data, merge) => writeFile(ops, normalizePath(path), data, merge),
  };
}
