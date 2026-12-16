import { expect, test } from "vitest";
import { isDrawTool, isTextTool, pencilPans, selectionBarShows, setToolColor, textToolTakes, toolColor, toolColorKey, ToolState, type ReaderTool } from "../src/reader/tools";
import { mergeSettings } from "../src/settings";

test("only tools that make something in a color have a color", () => {
  expect(toolColorKey(null)).toBeNull();
  expect(toolColorKey("eraser")).toBeNull();
  expect(toolColorKey("laser")).toBeNull();
  expect(toolColorKey("pen")).toBe("pen");
  expect(toolColorKey("highlighter")).toBe("highlighter");
  expect(toolColorKey("area")).toBe("area");
  expect(toolColorKey("highlight")).toBe("highlight");
});

test("each tool's color comes from its own setting", () => {
  const s = mergeSettings({});
  expect(toolColor(s, "highlight")).toBe("#ffd400");
  expect(toolColor(s, "underline")).toBe("#ff6666");
  expect(toolColor(s, "area")).toBe("#2ea8e5");
  expect(toolColor(s, "pen")).toBe("#2ea8e5");
  expect(toolColor(s, "eraser")).toBeNull();
});

test("setting a tool's color changes only that tool", () => {
  const s = mergeSettings({});
  setToolColor(s, "pen", 5);
  setToolColor(s, "text", 6);
  setToolColor(s, "laser", 2);
  expect(s.ink.pen.color).toBe(5);
  expect(s.ink.highlighter.color).toBe(0);
  expect(s.toolColors.text).toBe(6);
  expect(s.toolColors.highlight).toBe(0);
  expect(toolColor(s, "text")).toBe("#f19837");
});

test("draw tools are told apart from annotation tools", () => {
  const all: ReaderTool[] = ["highlight", "underline", "note", "text", "area", "pen", "highlighter", "eraser", "laser"];
  expect(all.filter(isDrawTool)).toEqual(["pen", "highlighter", "eraser", "laser"]);
  expect(isDrawTool(null)).toBe(false);
});

test("one tool at a time: toggling the active tool turns it off, and listeners hear each change once", () => {
  const tools = new ToolState();
  const heard: Array<ReaderTool | null> = [];
  const off = tools.onChange((t) => heard.push(t));
  tools.toggle("note");
  tools.toggle("pen");
  tools.toggle("pen");
  tools.set(null);
  off();
  tools.set("area");
  expect(heard).toEqual(["note", "pen", null]);
  expect(tools.active).toBe("area");
});

test("highlight and underline are the text tools; a mouse or Pencil drag uses them, a finger scrolls", () => {
  expect(isTextTool("highlight")).toBe(true);
  expect(isTextTool("underline")).toBe(true);
  expect(isTextTool("note")).toBe(false);
  expect(isTextTool(null)).toBe(false);
  expect(textToolTakes("mouse")).toBe(true);
  expect(textToolTakes("pen")).toBe(true);
  expect(textToolTakes("touch")).toBe(false);
});

test("the selection bar shows unless a text tool already turned the selection into an annotation", () => {
  expect(selectionBarShows(null, "mouse")).toBe(true);
  expect(selectionBarShows("note", "mouse")).toBe(true);
  expect(selectionBarShows("highlight", "mouse")).toBe(false);
  expect(selectionBarShows("underline", "pen")).toBe(false);
  // A finger's long-press selection still gets the bar, so its handles can be dragged first.
  expect(selectionBarShows("highlight", "touch")).toBe(true);
});

test("with a drag tool on, a Pencil doesn't pan the page; fingers still do", () => {
  expect(pencilPans(null)).toBe(true);
  expect(pencilPans("highlight")).toBe(false);
  expect(pencilPans("underline")).toBe(false);
  expect(pencilPans("area")).toBe(false);
  expect(pencilPans("pen")).toBe(false);
  expect(pencilPans("eraser")).toBe(false);
  // Tap tools: holding back the touch would cancel the tap's click on iPad.
  expect(pencilPans("note")).toBe(true);
  expect(pencilPans("text")).toBe(true);
});
