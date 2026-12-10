import type { DarkMode } from "../settings";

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

export function resolveDarkMode(setting: DarkMode, obsidianIsDark: boolean, isOriginal: boolean): boolean {
  if (isOriginal) return false;
  if (setting === "dark") return true;
  if (setting === "light") return false;
  return obsidianIsDark;
}
