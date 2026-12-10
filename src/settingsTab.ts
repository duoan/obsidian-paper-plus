import { App, PluginSettingTab, SecretComponent, Setting } from "obsidian";
import type PaperPlusPlugin from "./main";
import type { CitationClick, DarkMode } from "./settings";
import { S } from "./strings";

export class PaperPlusSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: PaperPlusPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName(S.settingOpenInPaperPlus)
      .setDesc(S.settingOpenInPaperPlusDesc)
      .addToggle((t) =>
        t.setValue(this.plugin.settings.openPdfsInPaperPlus).onChange(async (v) => {
          this.plugin.settings.openPdfsInPaperPlus = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(S.settingDarkMode)
      .setDesc(S.settingDarkModeDesc)
      .addDropdown((d) =>
        d
          .addOptions({ auto: S.darkModeAuto, light: S.darkModeLight, dark: S.darkModeDark })
          .setValue(this.plugin.settings.darkMode)
          .onChange(async (v) => {
            this.plugin.settings.darkMode = v as DarkMode;
            await this.plugin.saveSettings();
            this.plugin.refreshDarkMode();
          }),
      );

    new Setting(containerEl)
      .setName(S.settingCitationClick)
      .setDesc(S.settingCitationClickDesc)
      .addDropdown((d) =>
        d
          .addOptions({ browser: S.citationClickBrowser, jump: S.citationClickJump })
          .setValue(this.plugin.settings.citationClick)
          .onChange(async (v) => {
            this.plugin.settings.citationClick = v as CitationClick;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(S.settingS2Key)
      .setDesc(S.settingS2KeyDesc)
      .addComponent((el) =>
        new SecretComponent(this.app, el).setValue(this.plugin.settings.s2ApiKeySecret).onChange(async (v) => {
          this.plugin.settings.s2ApiKeySecret = v ?? "";
          await this.plugin.saveSettings();
          this.plugin.resetCitations();
        }),
      );
  }
}
