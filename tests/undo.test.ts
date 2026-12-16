import { expect, test } from "vitest";
import { EditHistory, redoAction, undoAction, UndoStack, type Change, type StoreAction, type UndoTarget } from "../src/annotations/undo";
import type { LogRecord } from "../src/store/log";

interface Item {
  id: string;
  v: number;
}

test("undo of a creation removes it; redo puts it back", () => {
  const s = new UndoStack<Change<Item>>();
  s.record({ before: null, after: { id: "a", v: 1 } });
  const change = s.undo();
  expect(change && undoAction(change)).toEqual({ remove: "a" });
  const again = s.redo();
  expect(again && redoAction(again)).toEqual({ put: { id: "a", v: 1 } });
});

test("undo of an edit restores the previous version; of a deletion restores the record", () => {
  const s = new UndoStack<Change<Item>>();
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
  const s = new UndoStack<Change<Item>>(3);
  for (let v = 1; v <= 5; v++) s.record({ before: null, after: { id: `i${v}`, v } });
  expect(s.canUndo()).toBe(true);
  const undone = [s.undo(), s.undo(), s.undo(), s.undo()].map((c) => c?.after?.id ?? null);
  expect(undone).toEqual(["i5", "i4", "i3", null]);
  s.record({ before: null, after: { id: "new", v: 9 } });
  expect(s.canRedo()).toBe(false);
  s.clear();
  expect(s.canUndo()).toBe(false);
});

test("one edit history across ink and annotations: undo order is global, each step applies to its own target", () => {
  const log: string[] = [];
  const target = (name: string): UndoTarget => ({
    apply: (a: StoreAction<LogRecord>) => log.push(`${name}:${"put" in a ? "put " + a.put.id : "remove " + a.remove}`),
  });
  const ink = target("ink");
  const ann = target("ann");
  const h = new EditHistory();
  h.record(ann, [{ before: null, after: { id: "h1", ts: 1 } }]);
  h.record(ink, [
    { before: { id: "s1", ts: 1 }, after: null },
    { before: { id: "s2", ts: 1 }, after: null },
  ]); // one eraser drag = one step
  expect(h.undo()).toBe(true);
  expect(h.undo()).toBe(true);
  expect(h.undo()).toBe(false);
  expect(h.redo()).toBe(true);
  expect(log).toEqual(["ink:put s2", "ink:put s1", "ann:remove h1", "ann:put h1"]);
  h.clear();
  expect(h.redo()).toBe(false);
});

test("EditHistory tells listeners whenever what can be undone or redone changes (for the iPad undo buttons)", () => {
  const h = new EditHistory();
  const target: UndoTarget = { apply: () => undefined };
  const seen: [boolean, boolean][] = [];
  const off = h.onChange(() => seen.push([h.canUndo(), h.canRedo()]));
  h.record(target, [{ before: null, after: { id: "a", ts: 1 } }]);
  h.undo();
  h.redo();
  h.clear();
  expect(seen).toEqual([
    [true, false],
    [false, true],
    [true, false],
    [false, false],
  ]);
  off();
  h.record(target, [{ before: null, after: { id: "b", ts: 2 } }]);
  expect(seen).toHaveLength(4);
});
