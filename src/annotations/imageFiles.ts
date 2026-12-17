import { TFile, type App } from "obsidian";
import type { ImageFiles } from "./areaImageJobs";

/** Area images in the vault. */
export function obsidianImageFiles(app: App): ImageFiles {
  return {
    has: (path) => app.vault.getAbstractFileByPath(path) !== null,
    async write(path, png) {
      const file = app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) {
        await app.vault.modifyBinary(file, png);
        return;
      }
      const folder = path.slice(0, path.lastIndexOf("/"));
      if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder).catch(() => undefined);
      await app.vault.createBinary(path, png);
    },
    async trash(path) {
      const file = app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) await app.fileManager.trashFile(file);
    },
  };
}
