import { isLogFileName, liveRecords, mergeRecords, nextTs, ownLogFileName, type LogKind, type LogRecord } from "./log";
import type { VaultIO } from "./vaultIO";

export interface RecordCodec<T> {
  encode(records: T[]): string;
  decode(text: string): T[];
}

/** Debounce timers; injectable so unit tests (no window) can drive saves with flush(). */
export interface Timers {
  set(cb: () => void, ms: number): number;
  clear(handle: number | undefined): void;
}

const windowTimers: Timers = {
  set: (cb, ms) => window.setTimeout(cb, ms),
  clear: (handle) => window.clearTimeout(handle),
};

const basename = (path: string): string => path.slice(path.lastIndexOf("/") + 1);
const parent = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf("/")));

/**
 * One paper's records of one kind across devices. Reads every `<kind>.*.md` in the folder (peers and
 * iCloud conflict copies), writes only this device's file, and merges newest-per-id.
 */
export class RecordStore<T extends LogRecord> {
  readonly ownPath: string;
  /** Records read from other files (peers, conflict copies), by path. */
  private readonly files = new Map<string, T[]>();
  /** This device's latest record per id, tombstones included: exactly what our file holds. */
  private readonly own = new Map<string, T>();
  private merged = new Map<string, T>();
  private readonly listeners = new Set<() => void>();
  private timer: number | undefined;
  private lastWritten: string | null = null;
  private saving: Promise<void> = Promise.resolve();

  constructor(
    private readonly io: VaultIO,
    readonly folder: string,
    private readonly kind: LogKind,
    readonly deviceId: string,
    private readonly codec: RecordCodec<T>,
    private readonly saveDelayMs = 400,
    private readonly timers: Timers = windowTimers,
  ) {
    this.ownPath = `${folder}/${ownLogFileName(kind, deviceId)}`;
  }

  async load(): Promise<void> {
    this.files.clear();
    for (const path of await this.io.list(this.folder)) {
      if (!isLogFileName(basename(path), this.kind)) continue;
      const text = await this.io.read(path);
      if (text === null) continue;
      const records = this.safeDecode(text);
      if (path === this.ownPath) {
        this.lastWritten = text;
        for (const r of records) this.adoptOwn(r);
      } else {
        this.files.set(path, records);
      }
    }
    this.recompute();
  }

  all(): T[] {
    return liveRecords(this.merged);
  }

  get(id: string): T | undefined {
    const r = this.merged.get(id);
    return r && !r.deleted ? r : undefined;
  }

  /** Save a new or changed record (stamped newer than what it replaces). */
  put(record: T): T {
    const saved = { ...record, ts: nextTs(this.merged.get(record.id)) };
    delete saved.deleted;
    this.own.set(saved.id, saved);
    this.changed();
    return saved;
  }

  remove(id: string): void {
    const prev = this.merged.get(id);
    if (!prev || prev.deleted) return;
    this.own.set(id, { id, ts: nextTs(prev), deleted: true } as T);
    this.changed();
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Re-read a file that changed, appeared or disappeared. Returns false for files that aren't ours to read. */
  async reloadFrom(path: string): Promise<boolean> {
    if (parent(path) !== this.folder || !isLogFileName(basename(path), this.kind)) return false;
    const text = await this.io.read(path);
    if (path === this.ownPath) {
      // Only we write this file; an outside change (link update, restore) can only add older or equal records.
      if (text === null || text === this.lastWritten) return true;
      for (const r of this.safeDecode(text)) this.adoptOwn(r);
    } else if (text === null) {
      this.files.delete(path);
    } else {
      this.files.set(path, this.safeDecode(text));
    }
    this.recompute();
    this.notify();
    return true;
  }

  /** Write pending changes now. */
  async flush(): Promise<void> {
    this.timers.clear(this.timer);
    this.timer = undefined;
    this.saving = this.saving.then(() => this.write());
    return this.saving;
  }

  private async write(): Promise<void> {
    const text = this.codec.encode([...this.own.values()]);
    if (text === this.lastWritten) return;
    this.lastWritten = text;
    await this.io.write(this.ownPath, text);
  }

  private adoptOwn(r: T): void {
    const current = this.own.get(r.id);
    if (!current || r.ts > current.ts) this.own.set(r.id, r);
  }

  private safeDecode(text: string): T[] {
    try {
      return this.codec.decode(text);
    } catch {
      return [];
    }
  }

  private changed(): void {
    this.recompute();
    this.notify();
    this.timers.clear(this.timer);
    this.timer = this.timers.set(() => void this.flush(), this.saveDelayMs);
  }

  private recompute(): void {
    this.merged = mergeRecords([...this.files.values(), [...this.own.values()]]);
  }

  private notify(): void {
    for (const cb of [...this.listeners]) {
      try {
        cb();
      } catch (e) {
        console.error("Paper Plus: store listener failed", e);
      }
    }
  }
}
