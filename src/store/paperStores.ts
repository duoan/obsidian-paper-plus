import { decodeAnnotations, encodeAnnotations } from "../annotations/codec";
import { colorName } from "../annotations/colors";
import type { Annotation } from "../annotations/model";
import { decodeInk, encodeInk } from "../ink/codec";
import type { Stroke } from "../ink/model";
import type PaperPlusPlugin from "../main";
import type { LogKind, LogRecord } from "./log";
import { RecordStore, type RecordCodec } from "./recordStore";
import { obsidianVaultIO } from "./vaultIO";

/** Record type stored under each log kind. */
export interface KindRecord {
  annotations: Annotation;
  ink: Stroke;
}

interface Entry {
  store: RecordStore<LogRecord>;
  loaded: Promise<void>;
  refs: number;
}

/**
 * One store per (kind, paper key), shared by PDF views and note blocks so an edit in one shows up in
 * the others at once. Reference-counted; flushed when the last user leaves.
 */
export class PaperStores {
  private readonly entries = new Map<string, Entry>();
  /** The PDF each paper key belongs to, as views report it (annotation files link to it). */
  private readonly pdfPaths = new Map<string, string>();

  constructor(private readonly plugin: PaperPlusPlugin) {}

  async acquire<K extends LogKind>(kind: K, key: string, pdfPath?: string): Promise<RecordStore<KindRecord[K]>> {
    if (pdfPath) this.pdfPaths.set(key, pdfPath);
    const id = `${kind}:${key}`;
    let entry = this.entries.get(id);
    if (!entry) {
      const store = new RecordStore<LogRecord>(obsidianVaultIO(this.plugin.app), `${this.plugin.settings.dataFolder}/${key}`, kind, this.plugin.deviceId, this.codec(kind, key));
      entry = { store, loaded: store.load(), refs: 0 };
      this.entries.set(id, entry);
    }
    entry.refs++;
    await entry.loaded;
    return entry.store as unknown as RecordStore<KindRecord[K]>;
  }

  async release(kind: LogKind, key: string): Promise<void> {
    const id = `${kind}:${key}`;
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.refs--;
    if (entry.refs > 0) return;
    this.entries.delete(id);
    await entry.store.flush();
  }

  /** The PDF a key's records belong to, if a view has told us. */
  pdfPath(key: string): string {
    return this.pdfPaths.get(key) ?? "";
  }

  private codec(kind: LogKind, key: string): RecordCodec<LogRecord> {
    const deviceId = this.plugin.deviceId;
    if (kind === "ink") {
      return { encode: (records) => encodeInk(records as Stroke[], { paperKey: key, deviceId }), decode: decodeInk };
    }
    return {
      encode: (records) =>
        encodeAnnotations(records as Annotation[], {
          pdfPath: this.pdfPath(key),
          paperKey: key,
          deviceId,
          colorName: (hex) => colorName(hex, this.plugin.settings.palette),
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
  watchVault(): void {
    const { plugin } = this;
    const changed = (path: string) => {
      if (!path.startsWith(plugin.settings.dataFolder + "/")) return;
      this.fileChanged(path).catch((e) => console.error("Paper Plus: could not reload", path, e));
    };
    plugin.app.workspace.onLayoutReady(() => {
      plugin.registerEvent(plugin.app.vault.on("create", (file) => changed(file.path)));
      plugin.registerEvent(plugin.app.vault.on("modify", (file) => changed(file.path)));
      plugin.registerEvent(plugin.app.vault.on("delete", (file) => changed(file.path)));
      plugin.registerEvent(
        plugin.app.vault.on("rename", (file, oldPath) => {
          changed(oldPath);
          changed(file.path);
        }),
      );
    });
  }

  async flushAll(): Promise<void> {
    await Promise.all([...this.entries.values()].map((e) => e.store.flush()));
  }
}
