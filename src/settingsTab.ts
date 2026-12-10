import { App, Platform, PluginSettingTab, SecretComponent, Setting } from "obsidian";
import { AGENT_IDS, type AgentId, type SummaryBackendSetting } from "./ai/agent";
import { AGENTS } from "./ai/registry";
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
      .setName(S.settingLinkPreview)
      .setDesc(S.settingLinkPreviewDesc)
      .addToggle((t) =>
        t.setValue(this.plugin.settings.linkPreview).onChange(async (v) => {
          this.plugin.settings.linkPreview = v;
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
    if (Platform.isDesktopApp) this.agentSettings(containerEl);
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

  /** Which way summaries go, and for each agent that may be used: where it is, and (Codex, Antigravity) its model. */
  private agentSettings(containerEl: HTMLElement): void {
    const backend = this.plugin.settings.summaryBackend;
    new Setting(containerEl)
      .setName(S.settingSummaryBackend)
      .setDesc(S.settingSummaryBackendDesc)
      .addDropdown((d) =>
        d
          .addOptions({
            auto: S.summaryBackendAuto,
            ...Object.fromEntries(AGENT_IDS.map((id) => [id, AGENTS[id].name])),
            api: S.summaryBackendApi,
          })
          .setValue(backend)
          .onChange(async (v) => {
            this.plugin.settings.summaryBackend = v as SummaryBackendSetting;
            await this.plugin.saveSettings();
            this.display();
          }),
      );
    const shown: AgentId[] = backend === "auto" ? [...AGENT_IDS] : backend === "api" ? [] : [backend];
    for (const id of shown) {
      const agent = AGENTS[id];
      const row = new Setting(containerEl).setName(S.settingAgentPath(agent.name));
      const showFound = (): void => {
        const found = this.plugin.findAgent(id);
        row.setDesc(found ? S.settingAgentFound(found) : S.settingAgentMissing(agent.command));
      };
      row.addText((t) =>
        t
          .setPlaceholder(agent.command)
          .setValue(this.plugin.settings.agentPaths[id])
          .onChange(async (v) => {
            this.plugin.settings.agentPaths[id] = v.trim();
            await this.plugin.saveSettings();
            showFound();
          }),
      );
      showFound();
      if ((id === "codex" || id === "antigravity") && backend === id) {
        new Setting(containerEl)
          .setName(S.settingAgentModel(agent.name))
          .setDesc(S.settingAgentModelDesc(agent.name, id === "codex" ? S.settingCodexModelHint : S.settingAntigravityModelHint))
          .addText((t) =>
            t.setValue(this.plugin.settings.agentModels[id]).onChange(async (v) => {
              this.plugin.settings.agentModels[id] = v.trim();
              await this.plugin.saveSettings();
            }),
          );
      }
    }
  }
}
