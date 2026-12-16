import { colorLabel } from "../annotations/colors";
import type PaperPlusPlugin from "../main";
import { DRAW_TOOLS, TEXT_SIZES, type DrawTool } from "../settings";
import { S } from "../strings";
import type { PaperView } from "./PaperView";
import { showPopover, type PopoverItem } from "./popover";
import { setToolColor, toolColorIndex } from "./tools";

/** Icon ids for the draw tools, as the Draw button and its menu show them. */
export const DRAW_ICONS: Record<DrawTool, string> = { pen: "pen-line", highlighter: "brush", eraser: "eraser", laser: "pp-laser-pointer" };

export function drawToolName(tool: DrawTool): string {
  return { pen: S.toolbarPen, highlighter: S.toolbarHighlighter, eraser: S.toolbarEraser, laser: S.toolbarLaser }[tool];
}

async function save(plugin: PaperPlusPlugin, view: PaperView): Promise<void> {
  await plugin.saveSettings();
  view.toolbar.updateTool();
}

/** The active tool's color, and the text size for the text tool. */
export function showColorMenu(view: PaperView, button: HTMLElement): void {
  const plugin = view.plugin;
  const tool = view.tools.active;
  const current = toolColorIndex(plugin.settings, tool);
  if (current === null) return;
  const palette = plugin.settings.palette;
  const colors: PopoverItem[] = palette.map((c, i) => ({
    label: colorLabel(c.color, palette),
    swatch: c.color,
    checked: i === current,
    onClick: () => {
      setToolColor(plugin.settings, view.tools.active, i);
      void save(plugin, view);
    },
  }));
  const sections = [colors];
  if (tool === "text") {
    sections.push(
      [S.textSmall, S.textMedium, S.textLarge].slice(0, TEXT_SIZES.length).map((label, i) => ({
        label,
        icon: "type",
        checked: i === plugin.settings.textSize,
        onClick: () => {
          plugin.settings.textSize = i;
          void save(plugin, view);
        },
      })),
    );
  }
  showPopover(view.contentEl, button, sections);
}

/** Pen, highlighter, eraser and laser, and the width of the pen or highlighter. */
export function showDrawMenu(view: PaperView, button: HTMLElement): void {
  const plugin = view.plugin;
  const chosen = plugin.settings.drawTool;
  const tools: PopoverItem[] = DRAW_TOOLS.map((tool) => ({
    label: drawToolName(tool),
    icon: DRAW_ICONS[tool],
    checked: tool === chosen,
    onClick: () => {
      plugin.settings.drawTool = tool;
      view.tools.set(tool);
      void save(plugin, view);
    },
  }));
  const sections = [tools];
  if (chosen === "pen" || chosen === "highlighter") {
    sections.push(
      [S.inkThin, S.inkMedium, S.inkThick].map((label, i) => ({
        label,
        icon: ["pp-width-thin", "pp-width-medium", "pp-width-thick"][i],
        checked: i === plugin.settings.ink[chosen].width,
        onClick: () => {
          plugin.settings.ink[chosen] = { ...plugin.settings.ink[chosen], width: i };
          view.tools.set(chosen);
          void save(plugin, view);
        },
      })),
    );
  }
  showPopover(view.contentEl, button, sections);
}
