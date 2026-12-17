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
  /**
   * Cuts dropped because their view moved on (another PDF, the tab closed), by path: true if the image was to be
   * replaced (after a move), so the next cut of that image replaces it even though one is there.
   */
  private readonly dropped = new Map<string, boolean>();
  /** Told when a cut is dropped because its view moved on, so another view still showing the paper can do it. */
  onDropped: ((key: string, id: string) => void) | null = null;

  constructor(private readonly files: ImageFiles) {}

  /** Cut an area's image and save it: only if it's missing, or over the old one with `replace`. */
  save<Doc>(view: ImageView<Doc>, key: string, id: string, path: string, replace: boolean): Promise<void> {
    return this.queue.run(path, () => this.cutAndSave(view, key, id, path, replace || this.dropped.get(path) === true));
  }

  /** Whether the cut of the image at `path` was dropped and not redone yet: a paper opening redoes it, whoever drew it. */
  wasDropped(path: string): boolean {
    return this.dropped.has(path);
  }

  /** An area was deleted (or its making undone): its image goes to the trash, unless the area is back by then. */
  trash<Doc>(view: ImageView<Doc>, key: string, id: string, path: string): Promise<void> {
    return this.queue.run(path, async () => {
      if (view.area(key, id)?.kind === "image") return;
      this.dropped.delete(path);
      try {
        await this.files.trash(path);
      } catch (e) {
        console.error("Paper+: could not move an area's image to the trash", e);
      }
    });
  }

  private async cutAndSave<Doc>(view: ImageView<Doc>, key: string, id: string, path: string, replace: boolean): Promise<void> {
    const shown = view.showing();
    if (shown?.key !== key) return this.drop(key, id, path, replace);
    const a = view.area(key, id);
    const rect = a?.rects[0];
    if (a?.kind !== "image" || !rect) return;
    if (this.files.has(path) && !replace) {
      this.dropped.delete(path);
      return;
    }
    let png: ArrayBuffer;
    try {
      png = await view.cut(shown.doc, a.page, rect);
    } catch (e) {
      // The view closed the document while cutting from it (another PDF, the tab closed, the paper reopened), which
      // makes the render fail: not a failure to report. Another view showing the paper cuts it, or this one when the
      // paper next opens here.
      if (view.showing()?.doc === shown.doc) view.failed(e);
      else this.drop(key, id, path, replace);
      return;
    }
    if (view.showing()?.key !== key) return this.drop(key, id, path, replace);
    try {
      await this.files.write(path, png);
      this.dropped.delete(path);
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

  /** A cut its view moved on from: remembered (a replace stays a replace) and handed to whoever shows the paper. */
  private drop(key: string, id: string, path: string, replace: boolean): void {
    this.dropped.set(path, replace || this.dropped.get(path) === true);
    this.onDropped?.(key, id);
  }
}
