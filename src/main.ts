import { Plugin } from "obsidian";
import { getPdfjs, type PdfjsBundle } from "./reader/pdfjs";
import { mergeSettings, type PaperPlusSettings } from "./settings";
import { PaperPlusSettingTab } from "./settingsTab";

export default class PaperPlusPlugin extends Plugin {
  declare settings: PaperPlusSettings;
  /** Development builds only: lets CLI checks load pdf.js without opening a view. */
  debugGetPdfjs?: () => PdfjsBundle;

  async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.addSettingTab(new PaperPlusSettingTab(this.app, this));
    if (process.env.NODE_ENV !== "production") this.debugGetPdfjs = getPdfjs;
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
