import { describe, expect, test, vi } from "vitest";
import type { App, SettingDefinition, SettingDefinitionGroup } from "obsidian";
import type PaperPlusPlugin from "../src/main";

vi.mock("obsidian", () => ({ PluginSettingTab: class {}, Menu: class {}, setIcon: () => undefined }));

const { PaperPlusSettingTab } = await import("../src/settingsTab");
const { DEFAULT_SETTINGS } = await import("../src/settings");
const { S } = await import("../src/strings");

function paletteGroup(): SettingDefinition[] {
  const plugin = { settings: { ...DEFAULT_SETTINGS, palette: DEFAULT_SETTINGS.palette.map((c) => ({ ...c })) } } as unknown as PaperPlusPlugin;
  const defs = new PaperPlusSettingTab({} as App, plugin).getSettingDefinitions();
  const group = defs.find((d): d is SettingDefinitionGroup => "heading" in d && d.heading === S.settingPalette);
  return group?.items ?? [];
}

describe("highlight colors settings", () => {
  test("every color row has the same shape, so the colors line up on a narrow screen", () => {
    const rows = paletteGroup().filter((d) => "render" in d && d.render);
    expect(rows).toHaveLength(DEFAULT_SETTINGS.palette.length);
    for (const row of rows) expect(row.desc).toBeUndefined();
  });

  test("the palette's explanation is a row of its own, before the colors", () => {
    const [first] = paletteGroup();
    // Obsidian draws no row for a setting with an empty name.
    expect(first?.name).toBe(S.settingPaletteIntro);
    expect(first?.desc).toBe(S.settingPaletteDesc);
    expect(first && "render" in first ? first.render : undefined).toBeUndefined();
    expect(first && "control" in first ? first.control : undefined).toBeUndefined();
  });
});

describe("settings rows on a narrow screen", () => {
  test("dropdown choices are short, so a dropdown leaves its setting's name and description room on an iPad", () => {
    const plugin = { settings: { ...DEFAULT_SETTINGS, palette: DEFAULT_SETTINGS.palette.map((c) => ({ ...c })) } } as unknown as PaperPlusPlugin;
    const defs = new PaperPlusSettingTab({} as App, plugin).getSettingDefinitions();
    const rows = defs.flatMap((d) => ("items" in d && Array.isArray(d.items) ? d.items : [d])) as SettingDefinition[];
    const labels = rows.flatMap((r) => ("control" in r && r.control?.type === "dropdown" ? Object.values(r.control.options) : []));
    expect(labels.length).toBeGreaterThan(5);
    for (const label of labels) expect(label.length, label).toBeLessThanOrEqual(20);
  });
});
