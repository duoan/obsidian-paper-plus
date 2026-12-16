import { DRAW_TOOLS, type AnnotationTool, type DrawTool, type PaperPlusSettings } from "../settings";

/** Every tool the reader toolbar offers; one is active at a time, or none. */
export type ReaderTool = AnnotationTool | DrawTool;
/** A tool with a color of its own. */
export type ColorKey = AnnotationTool | "pen" | "highlighter";

export function isDrawTool(tool: ReaderTool | null): tool is DrawTool {
  return tool !== null && (DRAW_TOOLS as readonly string[]).includes(tool);
}

/** Highlight and underline: tools that mark text. */
export function isTextTool(tool: ReaderTool | null): tool is "highlight" | "underline" {
  return tool === "highlight" || tool === "underline";
}

/** Text tools mark what a mouse or Pencil drags over; a finger scrolls (its long press still selects). */
export function textToolTakes(pointerType: string): boolean {
  return pointerType === "mouse" || pointerType === "pen";
}

/** Whether a finished selection gets the floating bar: not when a text tool already marked it. */
export function selectionBarShows(tool: ReaderTool | null, pointerType: string): boolean {
  return !(isTextTool(tool) && textToolTakes(pointerType));
}

/**
 * Whether a Pencil on the page pans it: not with a tool that drags (highlight, underline, area, drawing), whose drag
 * it makes. Tap tools (note, text) leave it panning: on iPad, holding back the touch would cancel the tap's click.
 */
export function pencilPans(tool: ReaderTool | null): boolean {
  return tool === null || tool === "note" || tool === "text";
}

/** The tool whose color the color button shows and sets: none for no tool, the eraser and the laser. */
export function toolColorKey(tool: ReaderTool | null): ColorKey | null {
  if (tool === null || tool === "eraser" || tool === "laser") return null;
  return tool;
}

function colorIndex(settings: PaperPlusSettings, key: ColorKey): number {
  return key === "pen" || key === "highlighter" ? settings.ink[key].color : settings.toolColors[key];
}

/** The tool's color as a hex string, or null when it has none. */
export function toolColor(settings: PaperPlusSettings, tool: ReaderTool | null): string | null {
  const key = toolColorKey(tool);
  if (!key) return null;
  const palette = settings.palette;
  return palette[colorIndex(settings, key)]?.color ?? palette[0]?.color ?? null;
}

/** The palette index of the tool's color, or null when it has none. */
export function toolColorIndex(settings: PaperPlusSettings, tool: ReaderTool | null): number | null {
  const key = toolColorKey(tool);
  return key ? colorIndex(settings, key) : null;
}

/** Give the tool a palette color (no-op for tools without one). */
export function setToolColor(settings: PaperPlusSettings, tool: ReaderTool | null, index: number): void {
  const key = toolColorKey(tool);
  if (key === "pen" || key === "highlighter") settings.ink[key] = { ...settings.ink[key], color: index };
  else if (key) settings.toolColors[key] = index;
}

/** The reader's active tool. Turning one on turns the previous one off. */
export class ToolState {
  active: ReaderTool | null = null;
  private readonly listeners = new Set<(tool: ReaderTool | null) => void>();

  set(tool: ReaderTool | null): void {
    if (tool === this.active) return;
    this.active = tool;
    for (const cb of [...this.listeners]) cb(tool);
  }

  /** Toolbar: pick a tool, or turn it off when it's already on. */
  toggle(tool: ReaderTool): void {
    this.set(this.active === tool ? null : tool);
  }

  onChange(cb: (tool: ReaderTool | null) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}
