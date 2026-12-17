import { App, PluginSettingTab, type SettingDefinition, type SettingDefinitionItem } from "obsidian";
import type PaperPlusPlugin from "./main";
import { DEFAULT_SETTINGS, PAGE_COLORS, settingValue, withSetting, type PaperPlusSettings } from "./settings";
import { pageColorName } from "./theme/pageColorMenu";
import { S } from "./strings";

type FolderKey = "notesFolder" | "pdfFolder" | "dataFolder";

/** Paper+'s settings, declared so Obsidian draws them and finds them in its settings search. */
export class PaperPlusSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: PaperPlusPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      { name: S.settingOpenInPaperPlus, desc: S.settingOpenInPaperPlusDesc, control: { type: "toggle", key: "openPdfsInPaperPlus" } },
      {
        name: S.settingPageColor,
        desc: S.settingPageColorDesc,
        control: { type: "dropdown", key: "pageColor", options: Object.fromEntries(PAGE_COLORS.map((c) => [c, pageColorName(c)])) },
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
          this.folder("dataFolder", S.settingDataFolder, S.settingDataFolderDesc),
          { name: S.settingShowDataInFileList, desc: S.settingShowDataInFileListDesc, control: { type: "toggle", key: "showDataInFileList" } },
        ],
      },
      {
        type: "group",
        heading: S.settingPalette,
        cls: "pp-settings-palette",
        // The explanation gets a row of its own: on a color row its long text pushed that row's color out of line.
        items: [
          { name: S.settingPaletteIntro, desc: S.settingPaletteDesc, aliases: [S.settingPalette] },
          ...this.plugin.settings.palette.map((_, i) => this.paletteColor(i)),
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    return settingValue(this.plugin.settings, key);
  }

  setControlValue(key: string, value: unknown): Promise<void> {
    return this.set(key, value);
  }

  /** Change one setting (tidied as saved settings are), save, and update what depends on it. */
  private async set(key: string, value: unknown): Promise<void> {
    Object.assign(this.plugin.settings, withSetting(this.plugin.settings, key, value));
    await this.plugin.saveSettings();
    if (key === "pageColor") this.plugin.refreshPageColors();
    if (key.startsWith("palette.")) this.plugin.paletteChanged();
    if (key === "s2ApiKeySecret") this.plugin.resetCitations();
  }

  private folder(key: FolderKey, name: string, desc: string): SettingDefinition {
    return { name, desc, control: { type: "folder", key, placeholder: DEFAULT_SETTINGS[key] } };
  }

  /** One palette entry: its color and an optional name. */
  private paletteColor(i: number): SettingDefinition {
    return {
      name: `${S.paletteColor} ${i + 1}`,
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
