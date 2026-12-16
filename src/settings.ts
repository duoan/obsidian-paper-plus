/** The page color: follow Obsidian's theme (as printed when it's light, dark when it's dark), or always one. */
export type PageColor = "auto" | "white" | "sepia" | "green" | "dark";
export type CitationClick = "browser" | "jump";
/** Reader tools that make annotations (Zotero's set, besides Draw). */
export type AnnotationTool = "highlight" | "underline" | "note" | "text" | "area";
/** Tools under the toolbar's Draw button. */
export type DrawTool = "pen" | "highlighter" | "eraser" | "laser";
export type SelectionKind = "highlight" | "underline";

export const ANNOTATION_TOOLS: readonly AnnotationTool[] = ["highlight", "underline", "note", "text", "area"];
export const DRAW_TOOLS: readonly DrawTool[] = ["pen", "highlighter", "eraser", "laser"];
/** Text box font sizes in PDF points, small to large. */
export const TEXT_SIZES: readonly number[] = [10, 14, 20];

export interface PaletteColor {
  /** CSS hex color. */
  color: string;
  /** Optional meaning, e.g. "Key idea"; shown instead of the color word. */
  name: string;
}

export const DEFAULT_PALETTE: readonly PaletteColor[] = [
  { color: "#ffd400", name: "" },
  { color: "#ff6666", name: "" },
  { color: "#5fb236", name: "" },
  { color: "#2ea8e5", name: "" },
  { color: "#a28ae5", name: "" },
  { color: "#e56eee", name: "" },
  { color: "#f19837", name: "" },
  { color: "#aaaaaa", name: "" },
];

export interface PaperPlusSettings {
  openPdfsInPaperPlus: boolean;
  pageColor: PageColor;
  citationClick: CitationClick;
  /** Hovering an internal link shows the PDF where it goes. */
  linkPreview: boolean;
  /** Show the annotation data folder in Obsidian's file list (hidden by default). */
  showDataInFileList: boolean;
  originalColorPaths: string[];
  /** Name of the Semantic Scholar key in Obsidian's secret storage (the key itself never enters data.json). */
  s2ApiKeySecret: string;
  /** Per-paper annotation/ink logs live in <dataFolder>/<paperKey>/. */
  dataFolder: string;
  /** Where paper notes are created. */
  notesFolder: string;
  /** Where imported PDFs are saved. */
  pdfFolder: string;
  palette: PaletteColor[];
  /** Last ink choices per tool: a palette index and a width preset index. */
  ink: Record<"pen" | "highlighter", InkChoice>;
  /** Palette index of each annotation tool's color. */
  toolColors: Record<AnnotationTool, number>;
  /** Index into TEXT_SIZES for new text boxes. */
  textSize: number;
  /** What the bar over a text selection makes: highlights or underlines. */
  selectionKind: SelectionKind;
  /** The tool the Draw button turns on. */
  drawTool: DrawTool;
}

export interface InkChoice {
  color: number;
  width: number;
}

export const DEFAULT_SETTINGS: PaperPlusSettings = {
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
  palette: DEFAULT_PALETTE.map((c) => ({ ...c })),
  ink: { pen: { color: 3, width: 1 }, highlighter: { color: 0, width: 1 } },
  toolColors: { highlight: 0, underline: 1, note: 0, text: 1, area: 3 },
  textSize: 1,
  selectionKind: "highlight",
  drawTool: "pen",
};

const isIndex = (n: unknown, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < max;

function toolColors(value: unknown): Record<AnnotationTool, number> {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_SETTINGS.toolColors };
  for (const tool of ANNOTATION_TOOLS) if (isIndex(v[tool], DEFAULT_PALETTE.length)) out[tool] = v[tool];
  return out;
}

function inkChoice(value: unknown, fallback: InkChoice): InkChoice {
  const v = value as Partial<InkChoice> | null | undefined;
  return { color: isIndex(v?.color, DEFAULT_PALETTE.length) ? v.color : fallback.color, width: isIndex(v?.width, 3) ? v.width : fallback.width };
}

export const PAGE_COLORS: readonly PageColor[] = ["auto", "white", "sepia", "green", "dark"];
const CITATION_CLICKS: readonly CitationClick[] = ["browser", "jump"];

function folder(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  return trimmed || fallback;
}

function palette(value: unknown): PaletteColor[] {
  const saved = Array.isArray(value) ? (value as unknown[]) : [];
  return DEFAULT_PALETTE.map((fallback, i) => {
    const c = saved[i] as { color?: unknown; name?: unknown } | undefined;
    const ok = c && typeof c.color === "string" && /^#[0-9a-f]{6}$/i.test(c.color) && typeof c.name === "string";
    return ok ? { color: (c.color as string).toLowerCase(), name: c.name as string } : { ...fallback };
  });
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function mergeSettings(saved: unknown): PaperPlusSettings {
  const raw = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  return {
    openPdfsInPaperPlus:
      typeof raw.openPdfsInPaperPlus === "boolean" ? raw.openPdfsInPaperPlus : DEFAULT_SETTINGS.openPdfsInPaperPlus,
    // Earlier versions had "Dark pages": always light is white, always dark is dark.
    pageColor: pick(raw.pageColor, PAGE_COLORS, raw.darkMode === "light" ? "white" : raw.darkMode === "dark" ? "dark" : DEFAULT_SETTINGS.pageColor),
    citationClick: pick(raw.citationClick, CITATION_CLICKS, DEFAULT_SETTINGS.citationClick),
    linkPreview: typeof raw.linkPreview === "boolean" ? raw.linkPreview : DEFAULT_SETTINGS.linkPreview,
    showDataInFileList: typeof raw.showDataInFileList === "boolean" ? raw.showDataInFileList : DEFAULT_SETTINGS.showDataInFileList,
    originalColorPaths: Array.isArray(raw.originalColorPaths)
      ? raw.originalColorPaths.filter((p): p is string => typeof p === "string")
      : [],
    s2ApiKeySecret: typeof raw.s2ApiKeySecret === "string" ? raw.s2ApiKeySecret : "",
    dataFolder: folder(raw.dataFolder, DEFAULT_SETTINGS.dataFolder),
    notesFolder: folder(raw.notesFolder, DEFAULT_SETTINGS.notesFolder),
    pdfFolder: folder(raw.pdfFolder, DEFAULT_SETTINGS.pdfFolder),
    palette: palette(raw.palette),
    ink: {
      pen: inkChoice((raw.ink as Record<string, unknown> | undefined)?.pen, DEFAULT_SETTINGS.ink.pen),
      highlighter: inkChoice((raw.ink as Record<string, unknown> | undefined)?.highlighter, DEFAULT_SETTINGS.ink.highlighter),
    },
    toolColors: toolColors(raw.toolColors),
    textSize: isIndex(raw.textSize, TEXT_SIZES.length) ? raw.textSize : DEFAULT_SETTINGS.textSize,
    selectionKind: pick(raw.selectionKind, ["highlight", "underline"] as const, DEFAULT_SETTINGS.selectionKind),
    drawTool: pick(raw.drawTool, DRAW_TOOLS, DEFAULT_SETTINGS.drawTool),
  };
}

/** A setting by its key, nested ones by dotted path ("ink.pen.color", "palette.0.color"). */
export function settingValue(settings: PaperPlusSettings, key: string): unknown {
  let value: unknown = settings;
  for (const part of key.split(".")) value = value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined;
  return value;
}

/** The settings with one value changed (by `settingValue`'s keys), checked and tidied as saved settings are. */
export function withSetting(settings: PaperPlusSettings, key: string, value: unknown): PaperPlusSettings {
  const copy = structuredClone(settings) as unknown as Record<string, unknown>;
  const parts = key.split(".");
  const last = parts.pop() ?? "";
  let at = copy;
  for (const part of parts) {
    const next = at[part];
    if (!next || typeof next !== "object") throw new Error(`No setting "${key}"`);
    at = next as Record<string, unknown>;
  }
  if (!(last in at)) throw new Error(`No setting "${key}"`);
  at[last] = value;
  return mergeSettings(copy);
}
