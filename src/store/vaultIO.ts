import { normalizePath, TFile, type App } from "obsidian";

/** The little file access the record store needs; in-memory in tests. */
export interface VaultIO {
  /** Paths of the files directly inside `folder` ([] if it doesn't exist). */
  list(folder: string): Promise<string[]>;
  /** File contents, or null if it doesn't exist. */
  read(path: string): Promise<string | null>;
  /** Create or replace a file, creating parent folders. */
  write(path: string, data: string): Promise<void>;
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  let path = "";
  for (const part of folder.split("/").filter(Boolean)) {
    path = path ? `${path}/${part}` : part;
    if (!(await app.vault.adapter.exists(path))) await app.vault.createFolder(path);
  }
}

export function obsidianVaultIO(app: App): VaultIO {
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
    async write(path, data) {
      const p = normalizePath(path);
      const file = app.vault.getFileByPath(p);
      if (file) {
        await app.vault.modify(file, data);
        return;
      }
      const parent = p.split("/").slice(0, -1).join("/");
      if (parent) await ensureFolder(app, parent);
      await app.vault.create(p, data);
    },
  };
}
