import type PaperPlusPlugin from "../main";
import { RecordStore } from "../store/recordStore";
import { obsidianVaultIO } from "../store/vaultIO";
import { decodeAnnotations, encodeAnnotations } from "./codec";
import { colorName } from "./colors";
import type { Annotation } from "./model";

interface Entry {
  store: RecordStore<Annotation>;
  loaded: Promise<void>;
  refs: number;
  pdfPath: string;
}

/**
 * One annotation store per paper key, shared by the PDF view and any note blocks showing it, so an
 * edit in one shows up in the other at once. Reference-counted; flushed when the last user leaves.
 */
export class AnnotationStores {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly plugin: PaperPlusPlugin) {}

  async acquire(key: string, pdfPath?: string): Promise<RecordStore<Annotation>> {
    let entry = this.entries.get(key);
    if (!entry) {
      const created: Entry = { refs: 0, pdfPath: pdfPath ?? "", store: null as unknown as RecordStore<Annotation>, loaded: Promise.resolve() };
      created.store = new RecordStore<Annotation>(obsidianVaultIO(this.plugin.app), `${this.plugin.settings.dataFolder}/${key}`, "annotations", this.plugin.deviceId, {
        encode: (records) =>
          encodeAnnotations(records, {
            pdfPath: created.pdfPath,
            paperKey: key,
            deviceId: this.plugin.deviceId,
            colorName: (hex) => colorName(hex, this.plugin.settings.palette),
          }),
        decode: decodeAnnotations,
      });
      created.loaded = created.store.load();
      entry = created;
      this.entries.set(key, entry);
    }
    entry.refs++;
    if (pdfPath) entry.pdfPath = pdfPath;
    await entry.loaded;
    return entry.store;
  }

  async release(key: string): Promise<void> {
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.refs--;
    if (entry.refs > 0) return;
    this.entries.delete(key);
    await entry.store.flush();
  }

  /** The PDF a key's annotations belong to, if a view has told us. */
  pdfPath(key: string): string {
    return this.entries.get(key)?.pdfPath ?? "";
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
