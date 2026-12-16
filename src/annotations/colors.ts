import type { PaletteColor } from "../settings";

const WORDS: Record<string, string> = {
  "#ffd400": "yellow",
  "#ff6666": "red",
  "#5fb236": "green",
  "#2ea8e5": "blue",
  "#a28ae5": "purple",
  "#e56eee": "magenta",
  "#f19837": "orange",
  "#aaaaaa": "gray",
};

/** What a color is called: the user's label, else a color word, else the hex digits. */
export function colorName(hex: string, palette: readonly PaletteColor[]): string {
  const lower = hex.toLowerCase();
  const label = palette.find((c) => c.color === lower)?.name.trim();
  if (label) return label.replace(/[|\]\n]/g, " ");
  return WORDS[lower] ?? lower.replace(/^#/, "");
}

/** What menus and labels call a color: the user's name as typed, else the color word capitalized, else the hex. */
export function colorLabel(hex: string, palette: readonly PaletteColor[]): string {
  const lower = hex.toLowerCase();
  const label = palette.find((c) => c.color === lower)?.name.trim();
  if (label) return label;
  const word = WORDS[lower];
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : lower;
}
