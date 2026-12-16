import { expect, test } from "vitest";
import { isDrawTool, setToolColor, toolColor, toolColorKey, ToolState, type ReaderTool } from "../src/reader/tools";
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
