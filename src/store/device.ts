import type { App } from "obsidian";

const STORAGE_KEY = "paper-plus-device-id";

/** e.g. "mac-3f9a": platform plus 4 random hex digits. */
export function makeDeviceId(platform: string, rand: () => number): string {
  const n = Math.min(0xffff, Math.floor(rand() * 0x10000));
  return `${platform}-${n.toString(16).padStart(4, "0")}`;
}

export function platformLabel(p: { isMacOS: boolean; isWin: boolean; isLinux: boolean; isIosApp: boolean; isAndroidApp: boolean; isTablet: boolean }): string {
  if (p.isIosApp) return p.isTablet ? "ipad" : "iphone";
  if (p.isAndroidApp) return p.isTablet ? "tablet" : "android";
  if (p.isMacOS) return "mac";
  if (p.isWin) return "win";
  if (p.isLinux) return "linux";
  return "device";
}

/** This device's id, kept in Obsidian's per-device local storage (never synced with the vault). */
export function getDeviceId(app: App, platform: string): string {
  const saved: unknown = app.loadLocalStorage(STORAGE_KEY);
  if (typeof saved === "string" && /^[a-z]+-[0-9a-f]{4}$/.test(saved)) return saved;
  const id = makeDeviceId(platform, Math.random);
  app.saveLocalStorage(STORAGE_KEY, id);
  return id;
}
