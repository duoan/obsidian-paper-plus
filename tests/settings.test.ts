import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings, settingValue, withSetting } from "../src/settings";

test("mergeSettings fills defaults", () => {
  expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  expect(mergeSettings({ pageColor: "sepia" }).pageColor).toBe("sepia");
  expect(mergeSettings({ pageColor: "bogus" }).pageColor).toBe("auto");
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
    pageColor: "auto",
    citationClick: "browser",
    linkPreview: true,
    showDataInFileList: false,
    originalColorPaths: [],
    s2ApiKeySecret: "",
    dataFolder: "Papers/_data",
    notesFolder: "Papers",
    pdfFolder: "Papers/pdf",
    palette: [
      { color: "#ffd400", name: "" },
      { color: "#ff6666", name: "" },
      { color: "#5fb236", name: "" },
      { color: "#2ea8e5", name: "" },
      { color: "#a28ae5", name: "" },
      { color: "#e56eee", name: "" },
      { color: "#f19837", name: "" },
      { color: "#aaaaaa", name: "" },
    ],
    ink: { pen: { color: 3, width: 1 }, highlighter: { color: 0, width: 1 } },
    toolColors: { highlight: 0, underline: 1, note: 0, text: 1, area: 3 },
    textSize: 1,
    selectionKind: "highlight",
    drawTool: "pen",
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

test("mergeSettings validates folders and the 8-color palette", () => {
  expect(mergeSettings({ dataFolder: "  Research/_pp/ ", notesFolder: "" }).dataFolder).toBe("Research/_pp");
  expect(mergeSettings({ notesFolder: "" }).notesFolder).toBe("Papers");
  const palette = mergeSettings({ palette: [{ color: "#123456", name: "Key idea" }, { color: "red", name: 3 }] }).palette;
  expect(palette).toHaveLength(8);
  expect(palette[0]).toEqual({ color: "#123456", name: "Key idea" });
  expect(palette[1]).toEqual({ color: "#ff6666", name: "" });
  expect(palette[4]).toEqual({ color: "#a28ae5", name: "" });
});

test("a 5-color palette saved by 1.1.0 keeps its colors and names and gains Zotero's other three", () => {
  const saved = [
    { color: "#ffd400", name: "" },
    { color: "#ff6666", name: "Question" },
    { color: "#5fb236", name: "" },
    { color: "#2ea8e5", name: "" },
    { color: "#a28ae5", name: "" },
  ];
  const palette = mergeSettings({ palette: saved }).palette;
  expect(palette.slice(0, 5)).toEqual(saved);
  expect(palette.slice(5).map((c) => c.color)).toEqual(["#e56eee", "#f19837", "#aaaaaa"]);
});

test("mergeSettings keeps valid tool colors, text size, selection kind and draw tool, and repairs others", () => {
  const ok = mergeSettings({ toolColors: { highlight: 7, underline: 2, note: 5, text: 0, area: 6 }, textSize: 2, selectionKind: "underline", drawTool: "laser" });
  expect(ok.toolColors).toEqual({ highlight: 7, underline: 2, note: 5, text: 0, area: 6 });
  expect(ok.textSize).toBe(2);
  expect(ok.selectionKind).toBe("underline");
  expect(ok.drawTool).toBe("laser");
  const bad = mergeSettings({ toolColors: { highlight: -1, text: 9, area: "x" }, textSize: 3, selectionKind: "note", drawTool: "brush" });
  expect(bad.toolColors).toEqual({ highlight: 0, underline: 1, note: 0, text: 1, area: 3 });
  expect(bad.textSize).toBe(1);
  expect(bad.selectionKind).toBe("highlight");
  expect(bad.drawTool).toBe("pen");
  expect(mergeSettings({ ink: { pen: { color: 7, width: 0 } } }).ink.pen).toEqual({ color: 7, width: 0 });
});

test("mergeSettings: the PDF folder defaults to Papers/pdf and is trimmed", () => {
  expect(mergeSettings({}).pdfFolder).toBe("Papers/pdf");
  expect(mergeSettings({ pdfFolder: " /Library/pdfs/ " }).pdfFolder).toBe("Library/pdfs");
  expect(mergeSettings({ pdfFolder: "" }).pdfFolder).toBe("Papers/pdf");
});

test("mergeSettings drops the AI summary and concept settings an earlier version saved", () => {
  const s = mergeSettings({
    claudeApiKeySecret: "claude",
    claudeModel: "claude-sonnet-5-5",
    summaryBackend: "codex",
    agentPaths: { codex: "/opt/codex" },
    agentModels: { codex: "gpt" },
    summarizeOnImport: true,
    claudeCodePath: "/opt/claude",
    conceptsFolder: "Ideas",
  });
  for (const key of ["claudeApiKeySecret", "claudeModel", "summaryBackend", "agentPaths", "agentModels", "summarizeOnImport", "claudeCodePath", "conceptsFolder"]) {
    expect(key in s, key).toBe(false);
  }
});

test("mergeSettings: the old Dark pages setting becomes the page color", () => {
  expect(mergeSettings({ darkMode: "auto" }).pageColor).toBe("auto");
  expect(mergeSettings({ darkMode: "light" }).pageColor).toBe("white");
  expect(mergeSettings({ darkMode: "dark" }).pageColor).toBe("dark");
  expect(mergeSettings({ darkMode: "dark", pageColor: "green" }).pageColor).toBe("green");
  expect("darkMode" in mergeSettings({ darkMode: "dark" })).toBe(false);
});

test("link previews on hover are on unless turned off", () => {
  expect(mergeSettings({}).linkPreview).toBe(true);
  expect(mergeSettings({ linkPreview: false }).linkPreview).toBe(false);
  expect(mergeSettings({ linkPreview: "no" }).linkPreview).toBe(true);
});

test("settingValue reads top-level and dotted keys", () => {
  const s = mergeSettings({ palette: [{ color: "#112233", name: "Key idea" }] });
  expect(settingValue(s, "pageColor")).toBe("auto");
  expect(settingValue(s, "ink.pen.color")).toBe(3);
  expect(settingValue(s, "palette.0.name")).toBe("Key idea");
  expect(settingValue(s, "nope.deeper")).toBeUndefined();
});

test("withSetting changes one value, tidied as saved settings are, and leaves the input alone", () => {
  const before = mergeSettings({});
  expect(withSetting(before, "pdfFolder", " /Library/pdf/ ").pdfFolder).toBe("Library/pdf");
  expect(withSetting(before, "notesFolder", "").notesFolder).toBe("Papers");
  expect(withSetting(before, "pageColor", "bogus").pageColor).toBe("auto");
  expect(withSetting(before, "palette.2.color", "#ABCDEF").palette[2]).toEqual({ color: "#abcdef", name: "" });
  expect(withSetting(before, "palette.1.name", "Question").palette[1]?.name).toBe("Question");
  expect(before).toEqual(DEFAULT_SETTINGS);
  expect(() => withSetting(before, "nope.deeper", 1)).toThrow();
});
