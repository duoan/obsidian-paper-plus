import type { LogRecord } from "../store/log";

/** One edit: the record before and after (null = didn't exist / was deleted). */
export interface Change<T> {
  before: T | null;
  after: T | null;
}

export type StoreAction<T> = { put: T } | { remove: string };

/** What undoing a change does to the store. */
export function undoAction<T extends { id: string }>(c: Change<T>): StoreAction<T> {
  if (c.before) return { put: c.before };
  return { remove: c.after?.id ?? "" };
}

/** What redoing a change does to the store. */
export function redoAction<T extends { id: string }>(c: Change<T>): StoreAction<T> {
  if (c.after) return { put: c.after };
  return { remove: c.before?.id ?? "" };
}

/** Session-only undo/redo stack of entries. */
export class UndoStack<E> {
  private done: E[] = [];
  private undone: E[] = [];

  constructor(private readonly capacity = 100) {}

  record(entry: E): void {
    this.done.push(entry);
    if (this.done.length > this.capacity) this.done.shift();
    this.undone = [];
  }

  undo(): E | null {
    const e = this.done.pop();
    if (!e) return null;
    this.undone.push(e);
    return e;
  }

  redo(): E | null {
    const e = this.undone.pop();
    if (!e) return null;
    this.done.push(e);
    return e;
  }

  canUndo(): boolean {
    return this.done.length > 0;
  }

  canRedo(): boolean {
    return this.undone.length > 0;
  }

  clear(): void {
    this.done = [];
    this.undone = [];
  }
}

/** Where an undo step is applied: a store (annotations or ink) of the open paper. */
export interface UndoTarget {
  apply(action: StoreAction<LogRecord>): void;
}

interface EditEntry {
  target: UndoTarget;
  changes: Change<LogRecord>[];
}

/** One view's undo history across annotations and ink. A step can hold several changes (an eraser drag). */
export class EditHistory {
  private readonly stack = new UndoStack<EditEntry>();
  private readonly listeners = new Set<() => void>();

  record(target: UndoTarget, changes: Change<LogRecord>[]): void {
    if (!changes.length) return;
    this.stack.record({ target, changes });
    this.changed();
  }

  undo(): boolean {
    const entry = this.stack.undo();
    if (!entry) return false;
    for (const change of [...entry.changes].reverse()) entry.target.apply(undoAction(change));
    this.changed();
    return true;
  }

  redo(): boolean {
    const entry = this.stack.redo();
    if (!entry) return false;
    for (const change of entry.changes) entry.target.apply(redoAction(change));
    this.changed();
    return true;
  }

  clear(): void {
    this.stack.clear();
    this.changed();
  }

  canUndo(): boolean {
    return this.stack.canUndo();
  }

  canRedo(): boolean {
    return this.stack.canRedo();
  }

  /** Called after every record, undo, redo and clear. Returns a function that stops it. */
  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private changed(): void {
    for (const cb of this.listeners) cb();
  }
}
