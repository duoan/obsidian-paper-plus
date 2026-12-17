import { imagePath } from "../annotations/areaImage";
import { decodeAnnotations, encodeAnnotations } from "../annotations/codec";
import { colorName } from "../annotations/colors";
import type { Annotation } from "../annotations/model";
import { decodeInk, encodeInk } from "../ink/codec";
import type { Stroke } from "../ink/model";
import type PaperPlusPlugin from "../main";
import type { PaperPlusSettings } from "../settings";
import type { LogKind, LogRecord } from "./log";
import { RecordStore, type RecordCodec } from "./recordStore";
import type { VaultIO } from "./vaultIO";

/** What the registry needs from the plugin (read live: settings and device id can change). */
export interface StoreHost {
  readonly settings: PaperPlusSettings;
  readonly deviceId: string;
}

/** Record type stored under each log kind. */
export interface KindRecord {
  annotations: Annotation;
  ink: Stroke;
}

interface Entry {
  store: RecordStore<LogRecord>;
  loaded: Promise<void>;
  /** Set once `loaded` has resolved. */
  ready: boolean;
  refs: number;
}

/**
 * One store per (kind, paper key), shared by PDF views and note blocks so an edit in one shows up in
 * the others at once. Reference-counted; flushed when the last user leaves, and dropped once that save is done.
 */
export class PaperStores {
  private readonly entries = new Map<string, Entry>();
  /** The PDF each paper key belongs to, as views report it (annotation files link to it). */
  private readonly pdfPaths = new Map<string, string>();

  /** Told when a paper's records stop saving (they keep retrying), and again when a view opens it while they still fail. */
  onWriteError: ((error: unknown, kind: LogKind, key: string) => void) | null = null;
  /** Told when a paper's records save again after failing. */
  onRecovered: ((kind: LogKind, key: string) => void) | null = null;

  constructor(
    private readonly host: StoreHost,
    private readonly io: VaultIO,
  ) {}

  /** The shared store for a paper's records; rejects (and keeps nothing) when its files can't be read. */
  async acquire<K extends LogKind>(kind: K, key: string, pdfPath?: string): Promise<RecordStore<KindRecord[K]>> {
    if (pdfPath) this.pdfPaths.set(key, pdfPath);
    const id = `${kind}:${key}`;
    let entry = this.entries.get(id);
    if (!entry) {
      const store = new RecordStore<LogRecord>(this.io, `${this.host.settings.dataFolder}/${key}`, kind, this.host.deviceId, this.codec(kind, key));
      store.onWriteError = (e) => this.onWriteError?.(e, kind, key);
      store.onRecovered = () => this.onRecovered?.(kind, key);
      const created: Entry = { store, loaded: store.load(), ready: false, refs: 0 };
      // A store nobody uses goes once everything is saved: after its last view's save, or a failing save's retry.
      store.onSettled = () => this.dropIfDone(id, created);
      created.loaded.then(
        () => (created.ready = true),
        () => undefined,
      );
      entry = created;
      this.entries.set(id, entry);
    }
    entry.refs++;
    try {
      await entry.loaded;
    } catch (e) {
      // Don't keep a store that never loaded: the next acquire reads the files again.
      if (this.entries.get(id) === entry) this.entries.delete(id);
      throw e;
    }
    return entry.store as unknown as RecordStore<KindRecord[K]>;
  }

  /**
   * A PDF view opened a paper: if its saves still fail (its last view closed meanwhile), say so again, or you'd go on
   * annotating unaware. Only views ask: a note's annotations block redrawn, an export or a copy shouldn't.
   */
  reportIfFailing(kind: LogKind, key: string): void {
    const store = this.entries.get(`${kind}:${key}`)?.store;
    if (store?.retrying) this.onWriteError?.(store.lastError, kind, key);
  }

  /** A paper's store right now, if a view already has it open and loaded; null otherwise. */
  open<K extends LogKind>(kind: K, key: string): RecordStore<KindRecord[K]> | null {
    const entry = this.entries.get(`${kind}:${key}`);
    return entry?.ready ? (entry.store as unknown as RecordStore<KindRecord[K]>) : null;
  }

  async release(kind: LogKind, key: string): Promise<void> {
    const id = `${kind}:${key}`;
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.refs--;
    if (entry.refs > 0) return;
    await entry.store.flush().catch(() => undefined); // reported through onWriteError; the store keeps retrying
    this.dropIfDone(id, entry);
  }

  /**
   * Let go of a store nobody uses once everything in it is saved. Until then it stays, also while a save keeps
   * failing: a view that opens the paper meanwhile gets this store, not a second one racing it to the same file with
   * fewer records.
   */
  private dropIfDone(id: string, entry: Entry): void {
    if (entry.refs <= 0 && entry.store.idle && this.entries.get(id) === entry) this.entries.delete(id);
  }

  /** A PDF was renamed or moved: annotation links written from now on point at its new path. */
  pdfRenamed(oldPath: string, newPath: string): void {
    for (const [key, path] of this.pdfPaths) if (path === oldPath) this.pdfPaths.set(key, newPath);
  }

  /** The PDF a key's records belong to, if a view has told us. */
  pdfPath(key: string): string {
    return this.pdfPaths.get(key) ?? "";
  }

  private codec(kind: LogKind, key: string): RecordCodec<LogRecord> {
    const deviceId = this.host.deviceId;
    if (kind === "ink") {
      return { encode: (records) => encodeInk(records as Stroke[], { paperKey: key, deviceId }), decode: decodeInk };
    }
    return {
      encode: (records) =>
        encodeAnnotations(records as Annotation[], {
          pdfPath: this.pdfPath(key),
          paperKey: key,
          deviceId,
          colorName: (hex) => colorName(hex, this.host.settings.palette),
          imagePath: (a) => imagePath(this.host.settings.dataFolder, key, a.id),
        }),
      decode: decodeAnnotations,
    };
  }

  /** A vault file changed: let the store whose folder holds it re-read it. */
  async fileChanged(path: string): Promise<void> {
    for (const entry of this.entries.values()) await entry.store.reloadFrom(path);
  }

  /**
   * Follow other devices' files as sync delivers them (create/modify), conflict copies being
   * resolved (rename) and files going away (delete). Started after layout-ready, so the vault's
   * initial "create" burst isn't replayed. Our own writes come back as "modify" and are skipped by
   * the store (same text as last written).
   */
  watchVault(plugin: PaperPlusPlugin): void {
    const changed = (path: string) => {
      if (!path.startsWith(plugin.settings.dataFolder + "/")) return;
      this.fileChanged(path).catch((e) => console.error("Paper+: could not reload", path, e));
    };
    plugin.app.workspace.onLayoutReady(() => {
      plugin.registerEvent(plugin.app.vault.on("create", (file) => changed(file.path)));
      plugin.registerEvent(plugin.app.vault.on("modify", (file) => changed(file.path)));
      plugin.registerEvent(plugin.app.vault.on("delete", (file) => changed(file.path)));
      plugin.registerEvent(
        plugin.app.vault.on("rename", (file, oldPath) => {
          this.pdfRenamed(oldPath, file.path);
          changed(oldPath);
          changed(file.path);
        }),
      );
    });
  }

  /** The plugin is unloading (after its last flushAll): no store schedules a save or a retry any more. */
  dispose(): void {
    for (const entry of this.entries.values()) entry.store.dispose();
  }

  async flushAll(): Promise<void> {
    await Promise.all([...this.entries.values()].map((e) => e.store.flush().catch(() => undefined)));
  }
}
