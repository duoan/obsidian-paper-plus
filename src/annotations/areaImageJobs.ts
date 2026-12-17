import type { Annotation, PdfRect } from "./model";
import { PathQueue } from "./pathQueue";

/** The vault side of area images (Obsidian's in the plugin, in memory in tests). */
export interface ImageFiles {
  /** Whether the vault lists something at `path`. */
  has(path: string): boolean;
  /** Create or replace the image at `path`, making its folder. */
  write(path: string, png: ArrayBuffer): Promise<void>;
  /** Move the image at `path` to the trash, if it's there. */
  trash(path: string): Promise<void>;
}

/** What a job needs from the view that asked for it. */
export interface ImageView<Doc> {
  /** The paper and document the view shows now; null when it shows none. */
  showing(): { key: string; doc: Doc } | null;
  /** The view's annotation `id` of paper `key`; undefined if it's gone or the view shows another paper. */
  area(key: string, id: string): Annotation | undefined;
  /** Render the PNG of a rect of a page of the document. */
  cut(doc: Doc, page: number, rect: PdfRect): Promise<ArrayBuffer>;
  /** The area's image was saved. */
  saved(area: Annotation): void;
  /** Saving the area's image failed. */
  failed(error: unknown): void;
}

/**
 * Area images: writes (missing, or `replace` after a move or a resize) and trashes. Jobs on one image run one after
 * another, in the order they were asked for, each with the area as it is by then.
 */
export class AreaImageJobs {
  private readonly queue = new PathQueue();

  constructor(private readonly files: ImageFiles) {}

  /** Cut an area's image and save it: only if it's missing, or over the old one with `replace`. */
  save<Doc>(view: ImageView<Doc>, key: string, id: string, path: string, replace: boolean): Promise<void> {
    return this.queue.run(path, () => this.cutAndSave(view, key, id, path, replace));
  }

  /** An area was deleted (or its making undone): its image goes to the trash, unless the area is back by then. */
  trash<Doc>(view: ImageView<Doc>, key: string, id: string, path: string): Promise<void> {
    return this.queue.run(path, async () => {
      if (view.area(key, id)?.kind === "image") return;
      try {
        await this.files.trash(path);
      } catch (e) {
        console.error("Paper+: could not move an area's image to the trash", e);
      }
    });
  }

  private async cutAndSave<Doc>(view: ImageView<Doc>, key: string, id: string, path: string, replace: boolean): Promise<void> {
    const shown = view.showing();
    const a = shown?.key === key ? view.area(key, id) : undefined;
    const rect = a?.rects[0];
    if (!shown || a?.kind !== "image" || !rect) return;
    if (this.files.has(path) && !replace) return;
    let png: ArrayBuffer;
    try {
      png = await view.cut(shown.doc, a.page, rect);
    } catch (e) {
      // The view closed the document while cutting from it (another PDF, the tab closed, the paper reopened), which
      // makes the render fail: not a failure to report. The image is cut again when the paper next opens here.
      if (view.showing()?.doc === shown.doc) view.failed(e);
      return;
    }
    if (view.showing()?.key !== key) return;
    try {
      await this.files.write(path, png);
      // The view moved to another paper while it saved: this paper's store isn't here to ask, so the image stays.
      if (view.showing()?.key !== key) return;
      // Deleted while it rendered: don't leave the image behind.
      const now = view.area(key, id);
      if (now?.kind !== "image") await this.files.trash(path);
      else view.saved(now);
    } catch (e) {
      view.failed(e);
    }
  }
}
