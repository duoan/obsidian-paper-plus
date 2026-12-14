import { AGENT_IDS, SUMMARY_BACKENDS, type AgentId, type SummaryBackendSetting } from "./ai/agentIds";

export type DarkMode = "auto" | "light" | "dark";
export type CitationClick = "browser" | "jump";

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
];

export interface PaperPlusSettings {
  openPdfsInPaperPlus: boolean;
  darkMode: DarkMode;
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
  /** Where "Create concept notes" puts keyword notes. */
  conceptsFolder: string;
  /** Name of the Claude API key in Obsidian's secret storage (the key itself never enters data.json). */
  claudeApiKeySecret: string;
  /** Claude model id used for summaries. */
  claudeModel: string;
  /** How summaries reach a model: a local agent (Claude Code, Codex, Antigravity), the Claude API key, or the first installed agent (auto). */
  summaryBackend: SummaryBackendSetting;
  /** Full path to each agent's program; empty means look in the usual install places. */
  agentPaths: Record<AgentId, string>;
  /** Model for Codex and Antigravity; empty means the agent's own default. Claude Code uses claudeModel. */
  agentModels: { codex: string; antigravity: string };
  /** Generate the AI summary right after importing a paper (costs an API call per import). */
  summarizeOnImport: boolean;
  palette: PaletteColor[];
  /** Last ink choices per tool: a palette index and a width preset index. */
  ink: Record<"pen" | "highlighter", InkChoice>;
}

export interface InkChoice {
  color: number;
  width: number;
}

export const DEFAULT_SETTINGS: PaperPlusSettings = {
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
  palette: DEFAULT_PALETTE.map((c) => ({ ...c })),
  ink: { pen: { color: 3, width: 1 }, highlighter: { color: 0, width: 1 } },
};

function inkChoice(value: unknown, fallback: InkChoice): InkChoice {
  const v = value as Partial<InkChoice> | null | undefined;
  const ok = (n: unknown, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < max;
  return { color: ok(v?.color, DEFAULT_PALETTE.length) ? v.color : fallback.color, width: ok(v?.width, 3) ? v.width : fallback.width };
}

const DARK_MODES: readonly DarkMode[] = ["auto", "light", "dark"];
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

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Each agent's path; `claudeCodePath` was where the previous version kept Claude Code's. */
function agentPaths(raw: unknown, legacyClaudeCode: unknown): Record<AgentId, string> {
  const saved = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = Object.fromEntries(AGENT_IDS.map((id) => [id, text(saved[id])])) as Record<AgentId, string>;
  if (!out["claude-code"]) out["claude-code"] = text(legacyClaudeCode);
  return out;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function mergeSettings(saved: unknown): PaperPlusSettings {
  const raw = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  return {
    openPdfsInPaperPlus:
      typeof raw.openPdfsInPaperPlus === "boolean" ? raw.openPdfsInPaperPlus : DEFAULT_SETTINGS.openPdfsInPaperPlus,
    darkMode: pick(raw.darkMode, DARK_MODES, DEFAULT_SETTINGS.darkMode),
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
    conceptsFolder: folder(raw.conceptsFolder, DEFAULT_SETTINGS.conceptsFolder),
    claudeApiKeySecret: typeof raw.claudeApiKeySecret === "string" ? raw.claudeApiKeySecret : "",
    claudeModel: typeof raw.claudeModel === "string" && raw.claudeModel.trim() ? raw.claudeModel.trim() : DEFAULT_SETTINGS.claudeModel,
    summaryBackend: pick(raw.summaryBackend, SUMMARY_BACKENDS, DEFAULT_SETTINGS.summaryBackend),
    agentPaths: agentPaths(raw.agentPaths, raw.claudeCodePath),
    agentModels: { codex: text((raw.agentModels as Record<string, unknown> | undefined)?.codex), antigravity: text((raw.agentModels as Record<string, unknown> | undefined)?.antigravity) },
    summarizeOnImport: typeof raw.summarizeOnImport === "boolean" ? raw.summarizeOnImport : false,
    palette: palette(raw.palette),
    ink: {
      pen: inkChoice((raw.ink as Record<string, unknown> | undefined)?.pen, DEFAULT_SETTINGS.ink.pen),
      highlighter: inkChoice((raw.ink as Record<string, unknown> | undefined)?.highlighter, DEFAULT_SETTINGS.ink.highlighter),
    },
  };
}

/** A setting by its key, nested ones by dotted path ("agentPaths.codex", "palette.0.color"). */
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
