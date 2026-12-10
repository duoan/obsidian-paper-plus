import { Platform, Plugin, TFile } from "obsidian";
import { PaperView, VIEW_TYPE } from "./reader/PaperView";
import { getPdfjs, type PdfjsBundle } from "./reader/pdfjs";
import { installOpenRedirect, openWithDefaultViewer } from "./reader/redirect";
import { mergeSettings, type PaperPlusSettings } from "./settings";
import { PaperPlusSettingTab } from "./settingsTab";
import { getDeviceId, platformLabel } from "./store/device";
import { S } from "./strings";

export default class PaperPlusPlugin extends Plugin {
  declare settings: PaperPlusSettings;
  /** Development builds only: lets CLI checks load pdf.js without opening a view. */
  debugGetPdfjs?: () => PdfjsBundle;
  /** This device's id; names the annotation/ink files this device writes. */
  deviceId = "";

  async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.deviceId = getDeviceId(this.app, platformLabel(Platform));
    this.addSettingTab(new PaperPlusSettingTab(this.app, this));
    if (process.env.NODE_ENV !== "production") this.debugGetPdfjs = getPdfjs;

    this.registerView(VIEW_TYPE, (leaf) => new PaperView(leaf, this));
    installOpenRedirect(this);
    // After the plugin is disabled and re-enabled, its tabs keep a placeholder view; rebuild them.
    this.app.workspace.onLayoutReady(() => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        if (leaf.view instanceof PaperView) continue;
        // Same-type setViewState only updates state, so go through "empty" to recreate the view.
        const state = leaf.getViewState();
        void leaf.setViewState({ type: "empty" }).then(() => leaf.setViewState(state));
      }
    });

    this.addCommand({
      id: "highlight-selection",
      name: S.commandHighlight,
      checkCallback: (checking) => this.withSelection(checking, (view) => view.annotations?.createFromSelection("highlight", this.settings.palette[0]?.color ?? "#ffd400")),
    });
    this.addCommand({
      id: "underline-selection",
      name: S.commandUnderline,
      checkCallback: (checking) => this.withSelection(checking, (view) => view.annotations?.createFromSelection("underline", this.settings.palette[0]?.color ?? "#ffd400")),
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file, _source, leaf) => {
        if (!(file instanceof TFile) || file.extension !== "pdf") return;
        const target = () => leaf ?? this.app.workspace.getLeaf(false);
        menu.addItem((item) =>
          item
            .setTitle(S.menuOpenInPaperPlus)
            .setIcon("book-open")
            .onClick(() => {
              void target().setViewState({ type: VIEW_TYPE, state: { file: file.path }, active: true });
            }),
        );
        menu.addItem((item) =>
          item
            .setTitle(S.menuOpenInDefault)
            .setIcon("file-text")
            .onClick(() => {
              void openWithDefaultViewer(target(), file);
            }),
        );
      }),
    );
  }

  /** checkCallback helper: available when the active Paper Plus view has a text selection. */
  private withSelection(checking: boolean, run: (view: PaperView) => void): boolean {
    const view = this.app.workspace.getActiveViewOfType(PaperView);
    if (!view?.annotations?.hasSelection()) return false;
    if (!checking) run(view);
    return true;
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  /** Re-render open papers after a colour setting changes. */
  refreshDarkMode(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.dark.refresh();
    }
  }

  /** Drop cached citation lookups (e.g. after the API key changes). */
  resetCitations(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof PaperView) leaf.view.citations?.reset(leaf.view.pdfDocument);
    }
  }
}
