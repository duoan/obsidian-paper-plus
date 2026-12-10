import { App, Platform, PluginSettingTab, SecretComponent, Setting } from "obsidian";
import type { SummaryBackendSetting } from "./ai/claudeCode";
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

    new Setting(containerEl).setName(S.settingCitationsHeading).setHeading();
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

    new Setting(containerEl).setName(S.settingLibraryHeading).setHeading();
    new Setting(containerEl)
      .setName(S.settingNotesFolder)
      .setDesc(S.settingNotesFolderDesc)
      .addText((t) =>
        t.setValue(this.plugin.settings.notesFolder).onChange(async (v) => {
          this.plugin.settings.notesFolder = v.trim().replace(/^\/+|\/+$/g, "") || "Papers";
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(S.settingPdfFolder)
      .setDesc(S.settingPdfFolderDesc)
      .addText((t) =>
        t.setValue(this.plugin.settings.pdfFolder).onChange(async (v) => {
          this.plugin.settings.pdfFolder = v.trim().replace(/^\/+|\/+$/g, "") || "Papers/pdf";
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(S.settingConceptsFolder)
      .setDesc(S.settingConceptsFolderDesc)
      .addText((t) =>
        t.setValue(this.plugin.settings.conceptsFolder).onChange(async (v) => {
          this.plugin.settings.conceptsFolder = v.trim().replace(/^\/+|\/+$/g, "") || "Concepts";
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(S.settingDataFolder)
      .setDesc(S.settingDataFolderDesc)
      .addText((t) =>
        t.setValue(this.plugin.settings.dataFolder).onChange(async (v) => {
          this.plugin.settings.dataFolder = v.trim().replace(/^\/+|\/+$/g, "") || "Papers/_data";
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName(S.settingAiHeading).setHeading();
    if (Platform.isDesktopApp) {
      new Setting(containerEl)
        .setName(S.settingSummaryBackend)
        .setDesc(S.settingSummaryBackendDesc)
        .addDropdown((d) =>
          d
            .addOptions({ auto: S.summaryBackendAuto, "claude-code": S.summaryBackendClaudeCode, api: S.summaryBackendApi })
            .setValue(this.plugin.settings.summaryBackend)
            .onChange(async (v) => {
              this.plugin.settings.summaryBackend = v as SummaryBackendSetting;
              await this.plugin.saveSettings();
              this.display();
            }),
        );
      if (this.plugin.settings.summaryBackend !== "api") {
        const path = new Setting(containerEl).setName(S.settingClaudeCodePath).addText((t) =>
          t
            .setPlaceholder("~/.local/bin/claude")
            .setValue(this.plugin.settings.claudeCodePath)
            .onChange(async (v) => {
              this.plugin.settings.claudeCodePath = v.trim();
              await this.plugin.saveSettings();
              showFound();
            }),
        );
        const showFound = (): void => {
          const found = this.plugin.findClaudeCode();
          path.setDesc(found ? S.settingClaudeCodeFound(found) : S.settingClaudeCodeMissing);
        };
        showFound();
      }
    }
    new Setting(containerEl)
      .setName(S.settingClaudeKey)
      .setDesc(S.settingClaudeKeyDesc)
      .addComponent((el) =>
        new SecretComponent(this.app, el).setValue(this.plugin.settings.claudeApiKeySecret).onChange(async (v) => {
          this.plugin.settings.claudeApiKeySecret = v ?? "";
          await this.plugin.saveSettings();
        }),
      );
    new Setting(containerEl)
      .setName(S.settingClaudeModel)
      .setDesc(S.settingClaudeModelDesc)
      .addText((t) =>
        t.setValue(this.plugin.settings.claudeModel).onChange(async (v) => {
          this.plugin.settings.claudeModel = v.trim() || "claude-opus-5-5";
          await this.plugin.saveSettings();
        }),
      );
    new Setting(containerEl)
      .setName(S.settingSummarizeOnImport)
      .setDesc(S.settingSummarizeOnImportDesc)
      .addToggle((t) =>
        t.setValue(this.plugin.settings.summarizeOnImport).onChange(async (v) => {
          this.plugin.settings.summarizeOnImport = v;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName(S.settingPalette).setDesc(S.settingPaletteDesc).setHeading();
    this.plugin.settings.palette.forEach((entry, i) => {
      new Setting(containerEl)
        .setName(`${S.paletteColor} ${i + 1}`)
        .addColorPicker((c) =>
          c.setValue(entry.color).onChange(async (v) => {
            entry.color = v.toLowerCase();
            await this.plugin.saveSettings();
          }),
        )
        .addText((t) =>
          t
            .setPlaceholder(S.paletteName)
            .setValue(entry.name)
            .onChange(async (v) => {
              entry.name = v;
              await this.plugin.saveSettings();
            }),
        );
    });
  }
}
