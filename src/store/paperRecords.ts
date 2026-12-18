import { nextTs, type LogKind, type LogRecord } from "./log";
import type { KindRecord, PaperStores } from "./paperStores";
import type { RecordStore } from "./recordStore";

/** What a view writes a paper's records through: the loaded store, or the marks made while it loads. */
export interface Records<T extends LogRecord> {
  all(): T[];
  get(id: string): T | undefined;
  put(record: T): T;
  remove(id: string): void;
}

/** A paper's store couldn't be read. `unsaved`: marks made while it was loading, which are lost (the notice says so). */
export class StoreLoadError extends Error {
  constructor(
    cause: unknown,
    readonly unsaved: number,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}

/** Marks made before the store has loaded: kept here, newest per id, and put into the store once it has. */
class Waiting<T extends LogRecord> implements Records<T> {
  private readonly records = new Map<string, T>();

  constructor(private readonly changed: () => void) {}

  get size(): number {
    return this.records.size;
  }

  all(): T[] {
    return [...this.records.values()];
  }

  get(id: string): T | undefined {
    return this.records.get(id);
  }

  put(record: T): T {
    const kept = { ...record, ts: nextTs(this.records.get(record.id)) };
    delete kept.deleted;
    this.records.set(kept.id, kept);
    this.changed();
    return kept;
  }

  /** Never saved, so nothing to leave behind: it just goes. */
  remove(id: string): void {
    if (this.records.delete(id)) this.changed();
  }

  /** Put every mark into the store, in the order made. */
  saveTo(store: RecordStore<T>): T[] {
    return this.all().map((r) => store.put(r));
  }
}

type Stores = Pick<PaperStores, "acquire" | "release" | "reportIfFailing">;

/**
 * One view's hold on a paper's records of one kind. A PDF shows (and its tools work) before its key is worked out and
 * its store has loaded, which on a slow iCloud vault takes seconds: a mark made meanwhile waits here, shown and
 * undoable like a saved one, and is saved once the store has loaded, also if the view has moved on by then.
 */
export class PaperRecords<K extends LogKind> {
  /** The paper's store and key, once loaded. */
  private loaded: { store: RecordStore<KindRecord[K]>; key: string } | null = null;
  private waiting: Waiting<KindRecord[K]> | null = null;
  /** The key of the paper loading, while it loads. */
  private keyed: Promise<string> | null = null;
  private token = 0;

  constructor(
    private readonly stores: Stores,
    private readonly kind: K,
    /** Told when marks made while loading change, or go because the store couldn't be read. */
    private readonly waitingChanged: () => void,
    /**
     * Asked, when the store couldn't be read, to put what is still being edited (a text box, a comment) before the
     * marks go, so the notice counts it and no editor is left writing to nothing.
     */
    private readonly finishEdits: () => void = () => undefined,
  ) {}

  get store(): RecordStore<KindRecord[K]> | null {
    return this.loaded?.store ?? null;
  }

  get key(): string | null {
    return this.loaded?.key ?? null;
  }

  /** Where marks go: the store once loaded, the waiting marks while it loads; null with no paper open. */
  get records(): Records<KindRecord[K]> | null {
    return this.store ?? this.waiting;
  }

  /** Whether a record may still come: it isn't among the marks made while loading, and the store hasn't loaded. */
  mayArrive(id: string): boolean {
    return !this.store && !this.waiting?.get(id);
  }

  /**
   * Load a paper's store (closing what was open). Marks can be made from the moment this is called. Resolves with
   * the store and the marks made meanwhile, now in it; with null if closed or replaced meanwhile (those marks are
   * saved all the same). Rejects with a StoreLoadError if the store can't be read.
   */
  async open(key: Promise<string>, pdfPath: string): Promise<{ store: RecordStore<KindRecord[K]>; key: string; saved: KindRecord[K][] } | null> {
    const closing = this.close();
    const token = this.token;
    const waiting = new Waiting<KindRecord[K]>(this.waitingChanged);
    this.waiting = waiting;
    this.keyed = key;
    await closing;
    let paperKey: string;
    let store: RecordStore<KindRecord[K]>;
    try {
      paperKey = await key;
      if (token !== this.token && !waiting.size) return null;
      store = await this.stores.acquire(this.kind, paperKey, pdfPath);
    } catch (e) {
      if (token === this.token) {
        this.finishEdits();
        this.waiting = null;
        this.keyed = null;
        this.waitingChanged();
      }
      throw new StoreLoadError(e, waiting.size);
    }
    const saved = waiting.saveTo(store);
    if (token !== this.token) {
      await this.stores.release(this.kind, paperKey);
      return null;
    }
    this.waiting = null;
    this.keyed = null;
    this.loaded = { store, key: paperKey };
    this.stores.reportIfFailing(this.kind, paperKey);
    return { store, key: paperKey, saved };
  }

  /**
   * Let go of the paper. Marks still waiting for the store are saved under the paper's key once it has loaded; that
   * key is read from the PDF, which goes once the view lets go, so this waits for it first (milliseconds).
   */
  async close(): Promise<void> {
    this.token++;
    const keyed = this.waiting?.size ? this.keyed : null;
    const key = this.key;
    this.waiting = null;
    this.keyed = null;
    this.loaded = null;
    if (keyed) await keyed.catch(() => undefined);
    if (key) await this.stores.release(this.kind, key);
  }
}
