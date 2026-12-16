import type { PageColor } from "../settings";

export type RGB = [number, number, number];

/** Parse `rgb()/rgba()` (comma or space syntax) or `#rgb/#rrggbb`. Anything else → null. */
export function parseCssColor(s: string): RGB | null {
  const str = s.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(str);
  if (hex) {
    let h = hex[1]!;
    if (h.length === 3) h = h.replace(/./g, (c) => c + c);
    return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as RGB;
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(str);
  if (fn) return [fn[1], fn[2], fn[3]].map((v) => Math.min(255, Math.round(Number(v)))) as RGB;
  return null;
}

/**
 * How a page is recoloured: `invert` for dark pages (text turns light, colours keep their hue), `tint` for light
 * coloured paper (white becomes the paper, black the ink, and each channel runs between them).
 */
export interface PagePalette {
  mode: "invert" | "tint";
  bg: RGB;
  fg: RGB;
}

/** Sepia paper with brown ink. */
export const SEPIA_PAGE: { bg: RGB; fg: RGB } = { bg: [0xf4, 0xec, 0xd8], fg: [0x5b, 0x46, 0x36] };
/** The soft "bean paste" green (豆沙绿) reading apps offer, with dark green-gray ink. */
export const GREEN_PAGE: { bg: RGB; fg: RGB } = { bg: [0xc7, 0xed, 0xcc], fg: [0x2b, 0x3a, 0x2e] };
/** Dark pages while Obsidian itself is light: Obsidian's default dark colours. */
export const DARK_PAGE: { bg: RGB; fg: RGB } = { bg: [0x1e, 0x1e, 0x1e], fg: [0xda, 0xda, 0xda] };

/**
 * The palette for the page color setting, or null for the page as printed. `theme` is Obsidian's background and
 * text colour, used for dark pages while Obsidian is dark, so the pages match it.
 */
export function resolvePagePalette(setting: PageColor, obsidianIsDark: boolean, isOriginal: boolean, theme: { bg: RGB; fg: RGB }): PagePalette | null {
  if (isOriginal || setting === "white") return null;
  if (setting === "sepia") return { mode: "tint", ...SEPIA_PAGE };
  if (setting === "green") return { mode: "tint", ...GREEN_PAGE };
  if (setting === "dark") return { mode: "invert", ...(obsidianIsDark ? theme : DARK_PAGE) };
  return obsidianIsDark ? { mode: "invert", ...theme } : null;
}
