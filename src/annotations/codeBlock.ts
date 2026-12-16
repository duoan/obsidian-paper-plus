import { MarkdownRenderChild, MarkdownRenderer, TFile, type MarkdownPostProcessorContext } from "obsidian";
import { blockKey, wikilinkTarget } from "../library/frontmatter";
import type PaperPlusPlugin from "../main";
import type { RecordStore } from "../store/recordStore";
import { S } from "../strings";
import type { Annotation } from "./model";
import { imagePath } from "./areaImage";
import { annotationsToMarkdown } from "./summary";

/** Parse the block body: "annotations" plus an optional "key: X" line. */
export function parseBlock(source: string): { kind: string; key: string | null } {
  let kind = "";
  let key: string | null = null;
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^key\s*:\s*(.+)$/i.exec(line);
    if (m?.[1]) key = m[1].trim().replace(/^["']|["']$/g, "");
    else if (!kind) kind = line.toLowerCase();
  }
  return { kind, key };
}

/** Markdown link from a note to a PDF location. */
export function pdfLink(plugin: PaperPlusPlugin, pdf: TFile | null, sourcePath: string, a: Annotation): string {
  if (!pdf) return `p.${a.page}`;
  return plugin.app.fileManager.generateMarkdownLink(pdf, sourcePath, `#page=${a.page}&ann=${a.id}`, `p.${a.page}`);
}

/** The PDF a paper note points at (frontmatter `pdf`), or the one an open view registered for the key. */
export function pdfForKey(plugin: PaperPlusPlugin, key: string, sourcePath: string): TFile | null {
  const note = plugin.app.vault.getFileByPath(sourcePath);
  const target = note ? wikilinkTarget(plugin.app.metadataCache.getFileCache(note)?.frontmatter?.pdf) : null;
  const viaNote = target ? plugin.app.metadataCache.getFirstLinkpathDest(target, sourcePath) : null;
  if (viaNote) return viaNote;
  const path = plugin.stores.pdfPath(key);
  return path ? plugin.app.vault.getFileByPath(path) : null;
}

class AnnotationsBlock extends MarkdownRenderChild {
  private store: RecordStore<Annotation> | null = null;
  private off: (() => void) | null = null;
  private timer: number | undefined;
  private released = false;

  constructor(
    el: HTMLElement,
    private readonly plugin: PaperPlusPlugin,
    private readonly key: string,
    private readonly sourcePath: string,
  ) {
    super(el);
  }

  onload(): void {
    this.containerEl.addClass("pp-annotations-block");
    this.containerEl.setText("…");
    void this.plugin.stores.acquire("annotations", this.key).then((store) => {
      if (this.released) {
        void this.plugin.stores.release("annotations", this.key);
        return;
      }
      this.store = store;
      this.off = store.onChange(() => {
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => void this.render(), 200);
      });
      void this.render();
    }).catch(() => {
      if (!this.released) this.containerEl.setText(S.blockUnreadable);
    });
  }

  onunload(): void {
    this.released = true;
    window.clearTimeout(this.timer);
    this.off?.();
    if (this.store) void this.plugin.stores.release("annotations", this.key);
  }

  private async render(): Promise<void> {
    const store = this.store;
    if (!store) return;
    const pdf = pdfForKey(this.plugin, this.key, this.sourcePath);
    const md = annotationsToMarkdown(store.all(), {
      link: (a) => pdfLink(this.plugin, pdf, this.sourcePath, a),
      image: (a) => imagePath(this.plugin.settings.dataFolder, this.key, a.id),
    });
    this.containerEl.empty();
    if (!md) {
      this.containerEl.createDiv({ cls: "pp-annotations-empty", text: S.blockNoAnnotations });
      return;
    }
    await MarkdownRenderer.render(this.plugin.app, md, this.containerEl, this.sourcePath, this);
  }
}

export function registerAnnotationsBlock(plugin: PaperPlusPlugin): void {
  plugin.registerMarkdownCodeBlockProcessor("paper-plus", (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
    const { kind, key: explicit } = parseBlock(source);
    if (kind !== "annotations") {
      el.createDiv({ cls: "pp-annotations-empty", text: S.blockUnknown });
      return;
    }
    const key = blockKey(
      explicit,
      ctx.frontmatter as Record<string, unknown> | undefined,
      plugin.app.metadataCache.getCache(ctx.sourcePath)?.frontmatter,
    );
    if (!key) {
      el.createDiv({ cls: "pp-annotations-empty", text: S.blockNoKey });
      return;
    }
    ctx.addChild(new AnnotationsBlock(el, plugin, key, ctx.sourcePath));
  });
}
