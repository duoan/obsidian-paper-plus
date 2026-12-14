import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings, settingValue, withSetting } from "../src/settings";

test("mergeSettings fills defaults", () => {
  expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  expect(mergeSettings({ darkMode: "dark" }).darkMode).toBe("dark");
  expect(mergeSettings({ darkMode: "bogus" }).darkMode).toBe("auto");
  expect(mergeSettings({ originalColorPaths: "x" }).originalColorPaths).toEqual([]);
});

test("mergeSettings keeps valid values and drops non-string paths", () => {
  const s = mergeSettings({
    openPdfsInPaperPlus: false,
    citationClick: "jump",
    originalColorPaths: ["a.pdf", 3, "b.pdf"],
  });
  expect(s.openPdfsInPaperPlus).toBe(false);
  expect(s.citationClick).toBe("jump");
  expect(s.originalColorPaths).toEqual(["a.pdf", "b.pdf"]);
});

test("DEFAULT_SETTINGS match the spec defaults", () => {
  expect(DEFAULT_SETTINGS).toEqual({
    openPdfsInPaperPlus: true,
    darkMode: "auto",
    citationClick: "browser",
    linkPreview: true,
    showDataInFileList: false,
    originalColorPaths: [],
    s2ApiKeySecret: "",
    dataFolder: "Papers/_data",
    notesFolder: "Papers",
    pdfFolder: "Papers/pdf",
    conceptsFolder: "Concepts",
    claudeApiKeySecret: "",
    claudeModel: "claude-opus-5-5",
    summaryBackend: "auto",
    agentPaths: { "claude-code": "", codex: "", antigravity: "" },
    agentModels: { codex: "", antigravity: "" },
    summarizeOnImport: false,
    palette: [
      { color: "#ffd400", name: "" },
      { color: "#ff6666", name: "" },
      { color: "#5fb236", name: "" },
      { color: "#2ea8e5", name: "" },
      { color: "#a28ae5", name: "" },
    ],
    ink: { pen: { color: 3, width: 1 }, highlighter: { color: 0, width: 1 } },
  });
});

test("mergeSettings keeps valid ink choices (palette index, width preset index) and repairs others", () => {
  expect(mergeSettings({ ink: { pen: { color: 1, width: 2 }, highlighter: { color: 4, width: 0 } } }).ink).toEqual({ pen: { color: 1, width: 2 }, highlighter: { color: 4, width: 0 } });
  expect(mergeSettings({ ink: { pen: { color: 9, width: -1 }, highlighter: "x" } }).ink).toEqual({ pen: { color: 3, width: 1 }, highlighter: { color: 0, width: 1 } });
});

test("mergeSettings keeps the S2 secret reference (a name, never the key)", () => {
  expect(mergeSettings({}).s2ApiKeySecret).toBe("");
  expect(mergeSettings({ s2ApiKeySecret: "semantic-scholar" }).s2ApiKeySecret).toBe("semantic-scholar");
  expect(mergeSettings({ s2ApiKeySecret: 42 }).s2ApiKeySecret).toBe("");
});

test("mergeSettings validates folders and the 5-color palette", () => {
  expect(mergeSettings({ dataFolder: "  Research/_pp/ ", notesFolder: "" }).dataFolder).toBe("Research/_pp");
  expect(mergeSettings({ notesFolder: "" }).notesFolder).toBe("Papers");
  const palette = mergeSettings({ palette: [{ color: "#123456", name: "Key idea" }, { color: "red", name: 3 }] }).palette;
  expect(palette).toHaveLength(5);
  expect(palette[0]).toEqual({ color: "#123456", name: "Key idea" });
  expect(palette[1]).toEqual({ color: "#ff6666", name: "" });
  expect(palette[4]).toEqual({ color: "#a28ae5", name: "" });
});

test("mergeSettings: PDF and concept folders default to Papers/pdf and Concepts and are trimmed", () => {
  expect(mergeSettings({})).toMatchObject({ pdfFolder: "Papers/pdf", conceptsFolder: "Concepts" });
  expect(mergeSettings({ pdfFolder: " /Library/pdfs/ ", conceptsFolder: "Ideas/" })).toMatchObject({ pdfFolder: "Library/pdfs", conceptsFolder: "Ideas" });
  expect(mergeSettings({ pdfFolder: "", conceptsFolder: 7 })).toMatchObject({ pdfFolder: "Papers/pdf", conceptsFolder: "Concepts" });
});

test("mergeSettings: Claude settings keep the secret's name only, the model id, and summarize-on-import (off)", () => {
  expect(mergeSettings({})).toMatchObject({ claudeApiKeySecret: "", claudeModel: "claude-opus-5-5", summarizeOnImport: false });
  expect(mergeSettings({ claudeApiKeySecret: "claude", claudeModel: " claude-sonnet-5-5 ", summarizeOnImport: true })).toMatchObject({ claudeApiKeySecret: "claude", claudeModel: "claude-sonnet-5-5", summarizeOnImport: true });
  expect(mergeSettings({ claudeApiKeySecret: 1, claudeModel: "", summarizeOnImport: "yes" })).toMatchObject({ claudeApiKeySecret: "", claudeModel: "claude-opus-5-5", summarizeOnImport: false });
});

test("mergeSettings: summaries go through the first installed agent by default; the route, agent paths and models are kept", () => {
  expect(mergeSettings({}).summaryBackend).toBe("auto");
  expect(mergeSettings({ summaryBackend: "antigravity" }).summaryBackend).toBe("antigravity");
  expect(mergeSettings({ summaryBackend: "codex" }).summaryBackend).toBe("codex");
  expect(mergeSettings({ summaryBackend: "cli" }).summaryBackend).toBe("auto");
  const s = mergeSettings({ agentPaths: { codex: " ~/bin/codex ", antigravity: 3, other: "x" }, agentModels: { antigravity: " gemini-4-neon-medium " } });
  expect(s.agentPaths).toEqual({ "claude-code": "", codex: "~/bin/codex", antigravity: "" });
  expect(s.agentModels).toEqual({ codex: "", antigravity: "gemini-4-neon-medium" });
});

test("mergeSettings: a Claude Code path saved by the previous version carries over", () => {
  expect(mergeSettings({ claudeCodePath: "/opt/claude" }).agentPaths["claude-code"]).toBe("/opt/claude");
  expect(mergeSettings({ claudeCodePath: "/opt/claude", agentPaths: { "claude-code": "/new/claude" } }).agentPaths["claude-code"]).toBe("/new/claude");
});

test("link previews on hover are on unless turned off", () => {
  expect(mergeSettings({}).linkPreview).toBe(true);
  expect(mergeSettings({ linkPreview: false }).linkPreview).toBe(false);
  expect(mergeSettings({ linkPreview: "no" }).linkPreview).toBe(true);
});

test("settingValue reads top-level and dotted keys", () => {
  const s = mergeSettings({ agentPaths: { codex: "/opt/codex" }, palette: [{ color: "#112233", name: "Key idea" }] });
  expect(settingValue(s, "darkMode")).toBe("auto");
  expect(settingValue(s, "agentPaths.codex")).toBe("/opt/codex");
  expect(settingValue(s, "palette.0.name")).toBe("Key idea");
  expect(settingValue(s, "nope.deeper")).toBeUndefined();
});

test("withSetting changes one value, tidied as saved settings are, and leaves the input alone", () => {
  const before = mergeSettings({});
  expect(withSetting(before, "pdfFolder", " /Library/pdf/ ").pdfFolder).toBe("Library/pdf");
  expect(withSetting(before, "notesFolder", "").notesFolder).toBe("Papers");
  expect(withSetting(before, "claudeModel", "  ").claudeModel).toBe("claude-opus-5-5");
  expect(withSetting(before, "darkMode", "bogus").darkMode).toBe("auto");
  expect(withSetting(before, "agentPaths.codex", " /opt/codex ").agentPaths).toEqual({ "claude-code": "", codex: "/opt/codex", antigravity: "" });
  expect(withSetting(before, "agentModels.antigravity", "gemini-3").agentModels.antigravity).toBe("gemini-3");
  expect(withSetting(before, "palette.2.color", "#ABCDEF").palette[2]).toEqual({ color: "#abcdef", name: "" });
  expect(withSetting(before, "palette.1.name", "Question").palette[1]?.name).toBe("Question");
  expect(before).toEqual(DEFAULT_SETTINGS);
  expect(() => withSetting(before, "nope.deeper", 1)).toThrow();
});
