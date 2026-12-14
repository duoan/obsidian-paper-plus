import { App, Platform, PluginSettingTab, type SettingDefinition, type SettingDefinitionItem } from "obsidian";
import { AGENT_IDS, AGENT_LABELS, type AgentId } from "./ai/agentIds";
import { agentsHint } from "./ai/route";
import type PaperPlusPlugin from "./main";
import { DEFAULT_SETTINGS, settingValue, withSetting, type PaperPlusSettings } from "./settings";
import { S } from "./strings";

type FolderKey = "notesFolder" | "pdfFolder" | "conceptsFolder" | "dataFolder";

/** Paper+'s settings, declared so Obsidian draws them and finds them in its settings search. */
export class PaperPlusSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: PaperPlusPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      { name: S.settingOpenInPaperPlus, desc: S.settingOpenInPaperPlusDesc, control: { type: "toggle", key: "openPdfsInPaperPlus" } },
      {
        name: S.settingDarkMode,
        desc: S.settingDarkModeDesc,
        control: { type: "dropdown", key: "darkMode", options: { auto: S.darkModeAuto, light: S.darkModeLight, dark: S.darkModeDark } },
      },
      {
        type: "group",
        heading: S.settingCitationsHeading,
        items: [
          {
            name: S.settingCitationClick,
            desc: S.settingCitationClickDesc,
            control: { type: "dropdown", key: "citationClick", options: { browser: S.citationClickBrowser, jump: S.citationClickJump } },
          },
          { name: S.settingLinkPreview, desc: S.settingLinkPreviewDesc, control: { type: "toggle", key: "linkPreview" } },
          { name: S.settingS2Key, desc: S.settingS2KeyDesc, control: { type: "secret", key: "s2ApiKeySecret" } },
        ],
      },
      {
        type: "group",
        heading: S.settingLibraryHeading,
        items: [
          this.folder("notesFolder", S.settingNotesFolder, S.settingNotesFolderDesc),
          this.folder("pdfFolder", S.settingPdfFolder, S.settingPdfFolderDesc),
          this.folder("conceptsFolder", S.settingConceptsFolder, S.settingConceptsFolderDesc),
          this.folder("dataFolder", S.settingDataFolder, S.settingDataFolderDesc),
          { name: S.settingShowDataInFileList, desc: S.settingShowDataInFileListDesc, control: { type: "toggle", key: "showDataInFileList" } },
        ],
      },
      {
        type: "group",
        heading: S.settingAiHeading,
        items: [
          {
            name: S.settingSummaryBackend,
            desc: this.agentsConnected() ? S.settingSummaryBackendDesc : S.settingSummaryBackendDescNoAgents,
            control: {
              type: "dropdown",
              key: "summaryBackend",
              options: {
                auto: this.agentsConnected() ? S.summaryBackendAuto : S.summaryBackendAutoNoAgents,
                // Agents while Paper+ Agents is there; a saved one stays listed so the choice still shows.
                ...Object.fromEntries(
                  AGENT_IDS.filter((id) => this.agentsConnected() || id === this.plugin.settings.summaryBackend).map((id) => [id, AGENT_LABELS[id].name]),
                ),
                api: S.summaryBackendApi,
              },
            },
          },
          // Paper+ Agents is desktop-only: Obsidian doesn't load it on a phone or tablet (nor on a Mac emulating one).
          { name: S.settingLocalAgents, desc: this.agentsHint() ?? "", visible: () => this.agentsHint() !== null },
          ...AGENT_IDS.flatMap((id) => this.agentSettings(id)),
          { name: S.settingClaudeKey, desc: S.settingClaudeKeyDesc, control: { type: "secret", key: "claudeApiKeySecret" } },
          {
            name: S.settingClaudeModel,
            desc: S.settingClaudeModelDesc,
            control: { type: "text", key: "claudeModel", placeholder: DEFAULT_SETTINGS.claudeModel },
          },
          { name: S.settingSummarizeOnImport, desc: S.settingSummarizeOnImportDesc, control: { type: "toggle", key: "summarizeOnImport" } },
        ],
      },
      {
        type: "group",
        heading: S.settingPalette,
        items: this.plugin.settings.palette.map((_, i) => this.paletteColor(i)),
      },
    ];
  }

  /** Paper+ Agents came or went: the agent choices and rows follow. */
  refreshAgents(): void {
    this.update();
  }

  private agentsHint(): string | null {
    return agentsHint({ mobile: Platform.isMobile, agents: this.plugin.agents?.state ?? "missing" });
  }

  private agentsConnected(): boolean {
    return this.plugin.agents?.state === "connected";
  }

  getControlValue(key: string): unknown {
    return settingValue(this.plugin.settings, key);
  }

  setControlValue(key: string, value: unknown): Promise<void> {
    return this.set(key, value);
  }

  /** Change one setting (tidied as saved settings are), save, and update what depends on it. */
  private async set(key: string, value: unknown): Promise<void> {
    const before = this.plugin.settings.summaryBackend;
    Object.assign(this.plugin.settings, withSetting(this.plugin.settings, key, value));
    await this.plugin.saveSettings();
    if (key === "darkMode") this.plugin.refreshDarkMode();
    if (key === "s2ApiKeySecret") this.plugin.resetCitations();
    if (this.plugin.settings.summaryBackend !== before) this.refreshDomState();
  }

  private folder(key: FolderKey, name: string, desc: string): SettingDefinition {
    return { name, desc, control: { type: "folder", key, placeholder: DEFAULT_SETTINGS[key] } };
  }

  /**
   * Where an agent's program is (shown with the backends that may use it: auto, or the agent itself) and, for Codex
   * and Antigravity, its model (shown when that agent is chosen).
   */
  private agentSettings(id: AgentId): SettingDefinition[] {
    const agent = AGENT_LABELS[id];
    const backend = (): PaperPlusSettings["summaryBackend"] => this.plugin.settings.summaryBackend;
    const rows: SettingDefinition[] = [
      {
        name: S.settingAgentPath(agent.name),
        aliases: [agent.command],
        visible: () => this.agentsConnected() && (backend() === "auto" || backend() === id),
        render: (setting) => {
          const showFound = (): void => {
            const found = this.plugin.findAgent(id);
            setting.setDesc(found ? S.settingAgentFound(found) : S.settingAgentMissing(agent.command));
          };
          setting.addText((t) =>
            t
              .setPlaceholder(agent.command)
              .setValue(this.plugin.settings.agentPaths[id])
              .onChange(async (v) => {
                await this.set(`agentPaths.${id}`, v);
                showFound();
              }),
          );
          showFound();
        },
      },
    ];
    if (id === "codex" || id === "antigravity") {
      rows.push({
        name: S.settingAgentModel(agent.name),
        desc: S.settingAgentModelDesc(agent.name, id === "codex" ? S.settingCodexModelHint : S.settingAntigravityModelHint),
        visible: () => this.agentsConnected() && backend() === id,
        control: { type: "text", key: `agentModels.${id}` },
      });
    }
    return rows;
  }

  /** One palette entry: its color and an optional name. The first row explains the palette. */
  private paletteColor(i: number): SettingDefinition {
    return {
      name: `${S.paletteColor} ${i + 1}`,
      ...(i === 0 ? { desc: S.settingPaletteDesc } : {}),
      aliases: [S.settingPalette],
      render: (setting) => {
        const entry = (): PaperPlusSettings["palette"][number] | undefined => this.plugin.settings.palette[i];
        setting
          .addColorPicker((c) => c.setValue(entry()?.color ?? "#ffd400").onChange((v) => void this.set(`palette.${i}.color`, v)))
          .addText((t) =>
            t
              .setPlaceholder(S.paletteName)
              .setValue(entry()?.name ?? "")
              .onChange((v) => void this.set(`palette.${i}.name`, v)),
          );
      },
    };
  }
}
