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

/** Session-only undo/redo history. */
export class UndoStack<T> {
  private done: Change<T>[] = [];
  private undone: Change<T>[] = [];

  constructor(private readonly capacity = 100) {}

  record(change: Change<T>): void {
    this.done.push(change);
    if (this.done.length > this.capacity) this.done.shift();
    this.undone = [];
  }

  undo(): Change<T> | null {
    const c = this.done.pop();
    if (!c) return null;
    this.undone.push(c);
    return c;
  }

  redo(): Change<T> | null {
    const c = this.undone.pop();
    if (!c) return null;
    this.done.push(c);
    return c;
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
