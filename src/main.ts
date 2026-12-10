import { Plugin, TFile } from "obsidian";
import { PaperView, VIEW_TYPE } from "./reader/PaperView";
import { getPdfjs, type PdfjsBundle } from "./reader/pdfjs";
import { installOpenRedirect, openWithDefaultViewer } from "./reader/redirect";
import { mergeSettings, type PaperPlusSettings } from "./settings";
import { PaperPlusSettingTab } from "./settingsTab";
import { S } from "./strings";

export default class PaperPlusPlugin extends Plugin {
  declare settings: PaperPlusSettings;
  /** Development builds only: lets CLI checks load pdf.js without opening a view. */
  debugGetPdfjs?: () => PdfjsBundle;

  async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.addSettingTab(new PaperPlusSettingTab(this.app, this));
    if (process.env.NODE_ENV !== "production") this.debugGetPdfjs = getPdfjs;

    this.registerView(VIEW_TYPE, (leaf) => new PaperView(leaf, this));
    installOpenRedirect(this);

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

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
