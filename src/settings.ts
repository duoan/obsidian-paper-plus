export type DarkMode = "auto" | "light" | "dark";
export type CitationClick = "browser" | "jump";

export interface PaperPlusSettings {
  openPdfsInPaperPlus: boolean;
  darkMode: DarkMode;
  citationClick: CitationClick;
  originalColorPaths: string[];
  /** Name of the Semantic Scholar key in Obsidian's secret storage (the key itself never enters data.json). */
  s2ApiKeySecret: string;
}

export const DEFAULT_SETTINGS: PaperPlusSettings = {
  openPdfsInPaperPlus: true,
  darkMode: "auto",
  citationClick: "browser",
  originalColorPaths: [],
  s2ApiKeySecret: "",
};

const DARK_MODES: readonly DarkMode[] = ["auto", "light", "dark"];
const CITATION_CLICKS: readonly CitationClick[] = ["browser", "jump"];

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
    originalColorPaths: Array.isArray(raw.originalColorPaths)
      ? raw.originalColorPaths.filter((p): p is string => typeof p === "string")
      : [],
    s2ApiKeySecret: typeof raw.s2ApiKeySecret === "string" ? raw.s2ApiKeySecret : "",
  };
}
