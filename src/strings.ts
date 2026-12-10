/** All user-facing strings. English only for v1. */
export const S = {
  settingOpenInPaperPlus: "Open PDFs in Paper Plus",
  settingOpenInPaperPlusDesc: "Open PDF files in the Paper Plus reader instead of the built-in PDF viewer.",
  settingDarkMode: "Dark pages",
  settingDarkModeDesc: "Recolor PDF pages to match your theme. Raster images keep their original colors.",
  darkModeAuto: "Follow theme",
  darkModeLight: "Always light",
  darkModeDark: "Always dark",
  settingCitationClick: "Clicking a citation",
  settingCitationClickDesc: "What a plain click on a citation like [12] does. Cmd/Ctrl-click does the other.",
  citationClickBrowser: "Open the cited paper in the browser",
  citationClickJump: "Jump to the reference list",
  settingS2Key: "Semantic Scholar API key",
  settingS2KeyDesc: "Optional. Stored on this device only. Without a key, lookups share a public rate limit.",
} as const;
