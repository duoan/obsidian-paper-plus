import { Plugin } from "obsidian";
import { mergeSettings, type PaperPlusSettings } from "./settings";
import { PaperPlusSettingTab } from "./settingsTab";

export default class PaperPlusPlugin extends Plugin {
  declare settings: PaperPlusSettings;

  async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    this.addSettingTab(new PaperPlusSettingTab(this.app, this));
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
