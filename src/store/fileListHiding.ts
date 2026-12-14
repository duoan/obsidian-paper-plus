import type { Plugin } from "obsidian";

/** On the annotation data folder's entry in Obsidian's file list; styles.css hides it. */
export const HIDDEN_FOLDER_CLASS = "pp-hidden-folder";

/** The folder to hide in the file list: the data folder, unless the setting shows it. */
export function folderToHide(settings: { dataFolder: string; showDataInFileList: boolean }): string | null {
  return settings.showDataInFileList || !settings.dataFolder ? null : settings.dataFolder;
}

const FOLDER_TITLE = ".nav-folder-title[data-path]";

/** Mark the folder at `path` in a file list, and only it (none when `path` is null). */
function markIn(root: HTMLElement, path: string | null): void {
  for (const title of Array.from(root.querySelectorAll<HTMLElement>(FOLDER_TITLE))) {
    const item = title.parentElement;
    if (item?.hasClass("nav-folder")) item.toggleClass(HIDDEN_FOLDER_CLASS, title.dataset.path === path);
  }
}

/**
 * Hides the annotation data folder in Obsidian's file list: its entry gets HIDDEN_FOLDER_CLASS. The list rebuilds
 * entries when folders open, files change or it's reopened, so each file list is watched and marked again; file lists
 * opened later are picked up on layout change. Unloading the plugin shows the folder again.
 */
export class DataFolderHider {
  private readonly watched = new Map<HTMLElement, MutationObserver>();
  private frame: number | null = null;

  constructor(
    private readonly plugin: Plugin,
    private readonly path: () => string | null,
  ) {
    plugin.registerEvent(plugin.app.workspace.on("layout-change", () => this.refresh()));
    plugin.app.workspace.onLayoutReady(() => this.refresh());
    plugin.register(() => this.stop());
  }

  /** Watch every open file list and mark the data folder in it; call after the setting or the folder changes. */
  refresh(): void {
    for (const [el, observer] of this.watched) {
      if (el.isConnected) continue;
      observer.disconnect();
      this.watched.delete(el);
    }
    for (const leaf of this.plugin.app.workspace.getLeavesOfType("file-explorer")) {
      const el = leaf.view.containerEl;
      if (this.watched.has(el)) continue;
      // Only added and removed entries: the class change itself isn't one, so marking doesn't wake this again.
      const observer = new MutationObserver(() => this.schedule());
      observer.observe(el, { childList: true, subtree: true });
      this.watched.set(el, observer);
    }
    this.mark();
  }

  private schedule(): void {
    if (this.frame !== null) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = null;
      this.mark();
    });
  }

  private mark(): void {
    const path = this.path();
    for (const el of this.watched.keys()) markIn(el, path);
  }

  private stop(): void {
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.frame = null;
    for (const [el, observer] of this.watched) {
      observer.disconnect();
      markIn(el, null);
    }
    this.watched.clear();
  }
}
