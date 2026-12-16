import { addIcon, Menu } from "obsidian";
import type { PaperView } from "../reader/PaperView";
import { PAGE_COLORS, type PageColor } from "../settings";
import { S } from "../strings";
import { DARK_PAGE, GREEN_PAGE, SEPIA_PAGE, type RGB } from "./color";

const hex = (c: RGB): string => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/** A dot of each page color for the menu, as reading apps show them; "Follow theme" uses Lucide's half-filled circle. */
const SWATCHES: Partial<Record<PageColor, string>> = {
  white: "#ffffff",
  sepia: hex(SEPIA_PAGE.bg),
  green: hex(GREEN_PAGE.bg),
  dark: hex(DARK_PAGE.bg),
};

const iconId = (color: PageColor): string => (SWATCHES[color] ? `pp-page-${color}` : "contrast");

export function pageColorName(color: PageColor): string {
  return { auto: S.pageColorAuto, white: S.pageColorWhite, sepia: S.pageColorSepia, green: S.pageColorGreen, dark: S.pageColorDark }[color];
}

/** Obsidian's icon registry, so menu items can show the dots. */
export function registerPageColorIcons(): void {
  for (const [color, fill] of Object.entries(SWATCHES)) {
    addIcon(`pp-page-${color}`, `<circle cx="50" cy="50" r="40" fill="${fill}" stroke="currentColor" stroke-width="6"/>`);
  }
}

/** The page colors under the toolbar button: one for every paper, plus this paper's original colors. */
export function showPageColorMenu(view: PaperView, button: HTMLElement): void {
  const current = view.plugin.settings.pageColor;
  const original = view.isOriginalColors();
  const menu = new Menu();
  for (const color of PAGE_COLORS) {
    menu.addItem((item) =>
      item
        .setTitle(pageColorName(color))
        .setIcon(iconId(color))
        .setChecked(!original && color === current)
        .onClick(() => {
          // Picking a color shows it here too, even on a paper kept in its original colors.
          void (async () => {
            if (view.isOriginalColors()) await view.toggleOriginalColors();
            await view.plugin.setPageColor(color);
          })();
        }),
    );
  }
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(S.pageColorOriginal)
      .setIcon("image")
      .setChecked(original)
      .onClick(() => void view.toggleOriginalColors()),
  );
  const at = button.getBoundingClientRect();
  menu.showAtPosition({ x: at.left, y: at.bottom }, button.doc);
}
