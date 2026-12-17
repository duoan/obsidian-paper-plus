import { isLogFileName, isOwnConflictCopy, liveRecords, mergeRecords, nextTs, ownLogFileName, type LogKind, type LogRecord } from "./log";
import type { VaultIO } from "./vaultIO";
import { windowTimers, type Timers } from "../util/timers";

export interface RecordCodec<T> {
  encode(records: T[]): string;
  decode(text: string): T[];
}

/** Debounce timers; injectable so unit tests (no window) can drive saves with flush(). */

/** How long to wait before retrying a save that failed. */
const RETRY_MS = 5000;

const basename = (path: string): string => path.slice(path.lastIndexOf("/") + 1);
const parent = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf("/")));

/**
 * One paper's records of one kind across devices. Reads every `<kind>.*.md` in the folder (peers and
 * iCloud conflict copies), writes only this device's file, and merges newest-per-id.
 */
export type { Timers };

export class RecordStore<T extends LogRecord> {
  readonly ownPath: string;
  /** Told when saving starts failing (once per run of failures); saving keeps retrying on its own. */
  onWriteError: ((error: unknown) => void) | null = null;
  /** Told when a save works again after failing. */
  onRecovered: (() => void) | null = null;
  /** Told after each save, written or failed. */
  onSettled: (() => void) | null = null;
  /** Why the last save failed, while saving fails. */
  lastError: unknown = null;
  /** Records read from other files (peers, conflict copies), by path. */
  private readonly files = new Map<string, T[]>();
  /** This device's latest record per id, tombstones included: exactly what our file holds. */
  private readonly own = new Map<string, T>();
  private merged = new Map<string, T>();
  private readonly listeners = new Set<() => void>();
  private timer: number | undefined;
  private lastWritten: string | null = null;
  private saving: Promise<void> = Promise.resolve();
  /** Saves asked for and not done yet. */
  private pending = 0;
  /** Let go as the plugin unloads: saves already asked for still run, nothing more is scheduled. */
  private disposed = false;
  private failing = false;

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

  /**
   * Read every log file in the folder. A peer file that can't be read (not downloaded yet, gone
   * mid-sync) is skipped until its next vault event; our own file failing fails the load, because a
   * store missing our records would overwrite them on its next save.
   */
  async load(): Promise<void> {
    this.files.clear();
    let adopted = false;
    for (const path of await this.io.list(this.folder)) {
      const name = basename(path);
      if (!isLogFileName(name, this.kind)) continue;
      const own = path === this.ownPath;
      const text = own ? await this.io.read(path) : await this.readPeer(path);
      if (text === null) continue;
      const records = this.safeDecode(text);
      if (own) {
        this.lastWritten = text;
        for (const r of records) this.adoptOwn(r);
      } else if (isOwnConflictCopy(name, this.kind, this.deviceId)) {
        for (const r of records) this.adoptOwn(r);
        adopted = true;
      } else {
        this.files.set(path, records);
      }
    }
    this.recompute();
    if (adopted) this.schedule();
  }

  /** Whether saving is failing (and being retried). */
  get retrying(): boolean {
    return this.failing;
  }

  /** Whether everything is saved: no save running, waiting or failing. */
  get idle(): boolean {
    return this.pending === 0 && this.timer === undefined && !this.failing;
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
    const name = basename(path);
    if (parent(path) !== this.folder || !isLogFileName(name, this.kind)) return false;
    let text: string | null;
    try {
      text = await this.io.read(path);
    } catch (e) {
      console.warn("Paper+: could not read", path, e);
      return true;
    }
    if (path === this.ownPath) {
      // Only we write this file. An outside change (a link update, a restore, a sync that kept an older
      // copy) can only bring older or equal records: keep ours, and rewrite the file if it lacks any.
      if (text === null || text === this.lastWritten) return true;
      for (const r of this.safeDecode(text)) this.adoptOwn(r);
      this.lastWritten = text;
      if (this.codec.encode([...this.own.values()]) !== text) this.schedule();
    } else if (isOwnConflictCopy(name, this.kind, this.deviceId)) {
      // A conflict copy of our own file: fold it in, so deleting the copy later loses nothing.
      if (text === null) return true;
      for (const r of this.safeDecode(text)) this.adoptOwn(r);
      this.schedule();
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
    // A failed save must not block the ones after it.
    this.pending++;
    const run = this.saving
      .catch(() => undefined)
      .then(() => this.write())
      .finally(() => {
        this.pending--;
        this.onSettled?.();
      });
    this.saving = run;
    return run;
  }

  private async write(): Promise<void> {
    // Nothing of ours and no file yet: opening a paper you don't annotate leaves no file behind.
    if (this.lastWritten === null && this.own.size === 0) return;
    const previous = this.lastWritten;
    let foundOnDisk = false;
    const fold = (existing: string): void => {
      for (const r of this.safeDecode(existing)) this.adoptOwn(r);
      foundOnDisk = true;
    };
    try {
      if (previous === null) {
        // We never read our file (it wasn't there when the paper loaded), yet it may be by now: iCloud putting it
        // back, listed or not yet. Read it first, so its records are merged, not replaced.
        const existing = await this.io.read(this.ownPath);
        if (existing !== null) {
          fold(existing);
          this.lastWritten = existing;
        }
      }
      const text = this.codec.encode([...this.own.values()]);
      if (text === this.lastWritten) {
        // Nothing to write; also when a save that threw had landed after all (the vault's echo showed our text).
        this.recovered();
        return;
      }
      this.lastWritten = text; // set before writing, so the vault's echo of this write is recognised
      await this.io.write(this.ownPath, text, (existing) => {
        // Our file turned up on disk between that read and our create: keep its records too.
        fold(existing);
        this.lastWritten = this.codec.encode([...this.own.values()]);
        return this.lastWritten;
      });
      this.recovered();
    } catch (e) {
      this.lastWritten = previous;
      this.lastError = e;
      if (!this.failing) {
        this.failing = true;
        this.onWriteError?.(e);
      }
      this.schedule(RETRY_MS);
      throw e;
    } finally {
      // Records found on disk show at once, whether or not the save that found them worked.
      if (foundOnDisk) {
        this.recompute();
        this.notify();
      }
    }
  }

  /** A save worked (or nothing was left to write): if saving was failing, say it's over. */
  private recovered(): void {
    if (!this.failing) return;
    this.failing = false;
    this.lastError = null;
    this.onRecovered?.();
  }

  private async readPeer(path: string): Promise<string | null> {
    try {
      return await this.io.read(path);
    } catch (e) {
      console.warn("Paper+: skipped a file that could not be read", path, e);
      return null;
    }
  }

  /**
   * The plugin is unloading: stop the debounce and the retries. A store left retrying would otherwise write, after the
   * plugin came back (enabled again, updated), its older records over what the new one saved.
   */
  dispose(): void {
    this.disposed = true;
    this.timers.clear(this.timer);
    this.timer = undefined;
  }

  private schedule(delayMs = this.saveDelayMs): void {
    if (this.disposed) return;
    this.timers.clear(this.timer);
    this.timer = this.timers.set(() => void this.flush().catch(() => undefined), delayMs);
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
    this.schedule();
  }

  private recompute(): void {
    this.merged = mergeRecords([...this.files.values(), [...this.own.values()]]);
  }

  private notify(): void {
    for (const cb of [...this.listeners]) {
      try {
        cb();
      } catch (e) {
        console.error("Paper+: store listener failed", e);
      }
    }
  }
}
