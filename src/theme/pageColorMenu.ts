import type { PaperView } from "../reader/PaperView";
import { showPopover, type PopoverItem } from "../reader/popover";
import { PAGE_COLORS, type PageColor } from "../settings";
import { S } from "../strings";
import { DARK_PAGE, GREEN_PAGE, SEPIA_PAGE, type RGB } from "./color";

const hex = (c: RGB): string => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/** A dot of each page color, as reading apps show them; "Follow theme" shows Lucide's half-filled circle. */
const SWATCHES: Partial<Record<PageColor, string>> = {
  white: "#ffffff",
  sepia: hex(SEPIA_PAGE.bg),
  green: hex(GREEN_PAGE.bg),
  dark: hex(DARK_PAGE.bg),
};

export function pageColorName(color: PageColor): string {
  return { auto: S.pageColorAuto, white: S.pageColorWhite, sepia: S.pageColorSepia, green: S.pageColorGreen, dark: S.pageColorDark }[color];
}

/** The page colors under the toolbar button: one for every paper, plus this paper's original colors. */
export function showPageColorMenu(view: PaperView, button: HTMLElement): void {
  const current = view.plugin.settings.pageColor;
  const original = view.isOriginalColors();
  const colors: PopoverItem[] = PAGE_COLORS.map((color) => ({
    label: pageColorName(color),
    swatch: SWATCHES[color],
    icon: SWATCHES[color] ? undefined : "contrast",
    checked: !original && color === current,
    onClick: () => {
      // Picking a color shows it here too, even on a paper kept in its original colors.
      void (async () => {
        if (view.isOriginalColors()) await view.toggleOriginalColors();
        await view.plugin.setPageColor(color);
      })();
    },
  }));
  showPopover(view.contentEl, button, [colors, [{ label: S.pageColorOriginal, icon: "image", checked: original, onClick: () => void view.toggleOriginalColors() }]]);
}
