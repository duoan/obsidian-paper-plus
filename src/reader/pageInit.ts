import { windowTimers, type Timers } from "../util/timers";

type Phase = "idle" | "initializing" | "first-render" | "fetching";

/**
 * Where pdf.js's PDFViewer is in showing a document. After setDocument it fetches the first page and dispatches
 * "pagesinit"; then, once the first page has rendered (at once when the viewer is hidden), it fetches every other
 * page until "pagesloaded". Destroying the document during the first step logs "Unable to initialize viewer",
 * and during the last one "Unable to get page N to initialize viewer" for each page still to come, so closing a
 * paper first waits for whichever step is running (`settle`).
 */
export class PageInit {
  private phase: Phase = "idle";
  private initialized: { promise: Promise<void>; resolve: () => void } | null = null;

  /** setDocument(doc) was called. */
  loading(): void {
    this.initialized?.resolve();
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    this.initialized = { promise, resolve };
    this.phase = "initializing";
  }

  /** "pagesinit"; `hidden` is whether the viewer was hidden then. */
  started(hidden: boolean): void {
    if (this.phase !== "initializing") return;
    this.initialized?.resolve();
    this.phase = hidden ? "fetching" : "first-render";
  }

  pageRendered(): void {
    if (this.phase === "first-render") this.phase = "fetching";
  }

  pagesLoaded(): void {
    if (this.phase === "fetching") this.phase = "idle";
  }

  /** The viewer no longer shows the document. */
  cleared(): void {
    this.initialized?.resolve();
    this.initialized = null;
    this.phase = "idle";
  }

  get fetching(): boolean {
    return this.phase === "fetching";
  }

  /**
   * Waits, at most `ms` per step, until destroying the document can't interrupt pdf.js. `pages` is the viewer's
   * pagesPromise: it resolves after "pagesloaded", and rejects when the document fails to open.
   */
  async settle(pages: () => Promise<unknown> | null, ms: number, timers: Timers = windowTimers): Promise<void> {
    if (this.phase === "initializing" && this.initialized) {
      const failed = pages()?.then(() => new Promise<void>(() => {})); // only its rejection ends the wait early
      await settleWithin(failed ? Promise.race([this.initialized.promise, failed]) : this.initialized.promise, ms, timers);
    }
    if (this.phase === "fetching") await settleWithin(pages(), ms, timers);
  }
}

/** Resolves when `p` settles, or after `ms`, whichever comes first; never rejects. */
export function settleWithin(p: Promise<unknown> | null, ms: number, timers: Timers = windowTimers): Promise<void> {
  if (!p) return Promise.resolve();
  return new Promise((resolve) => {
    const handle = timers.set(resolve, ms);
    const done = (): void => {
      timers.clear(handle);
      resolve();
    };
    p.then(done, done);
  });
}
