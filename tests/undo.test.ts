import { expect, test } from "vitest";
import { redoAction, undoAction, UndoStack } from "../src/annotations/undo";

interface Item {
  id: string;
  v: number;
}

test("undo of a creation removes it; redo puts it back", () => {
  const s = new UndoStack<Item>();
  s.record({ before: null, after: { id: "a", v: 1 } });
  const change = s.undo();
  expect(change && undoAction(change)).toEqual({ remove: "a" });
  const again = s.redo();
  expect(again && redoAction(again)).toEqual({ put: { id: "a", v: 1 } });
});

test("undo of an edit restores the previous version; of a deletion restores the record", () => {
  const s = new UndoStack<Item>();
  s.record({ before: { id: "a", v: 1 }, after: { id: "a", v: 2 } });
  s.record({ before: { id: "a", v: 2 }, after: null });
  expect(undoAction(s.undo()!)).toEqual({ put: { id: "a", v: 2 } });
  expect(undoAction(s.undo()!)).toEqual({ put: { id: "a", v: 1 } });
  expect(s.undo()).toBeNull();
  expect(redoAction(s.redo()!)).toEqual({ put: { id: "a", v: 2 } });
  expect(redoAction(s.redo()!)).toEqual({ remove: "a" });
  expect(s.redo()).toBeNull();
});

test("a new change clears redo; capacity drops the oldest", () => {
  const s = new UndoStack<Item>(3);
  for (let v = 1; v <= 5; v++) s.record({ before: null, after: { id: `i${v}`, v } });
  expect(s.canUndo()).toBe(true);
  const undone = [s.undo(), s.undo(), s.undo(), s.undo()].map((c) => c?.after?.id ?? null);
  expect(undone).toEqual(["i5", "i4", "i3", null]);
  s.record({ before: null, after: { id: "new", v: 9 } });
  expect(s.canRedo()).toBe(false);
  s.clear();
  expect(s.canUndo()).toBe(false);
});
