/** A pdf.js loading task, as far as closing it goes. */
export interface Destroyable {
  destroy(): Promise<void>;
}

/**
 * Opening and closing PDF documents. Every document shares one pdf.js worker, and pdf.js won't open a document while a
 * closing one tears that worker down ("PDFWorker.create - the worker is being destroyed"): a tab opening as another
 * closes failed with "Failed to open". Opens wait for every close in progress.
 */
export class PdfTasks {
  private readonly closing = new Set<Promise<void>>();

  /**
   * @param maxWaitMs How long an open waits for closes at most: a close that never ends (pdf.js's worker not answering)
   *   must not leave every later PDF blank. After that the open starts anyway, and shows its own error if pdf.js refuses.
   */
  constructor(
    private readonly maxWaitMs = 4000,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)),
  ) {}

  /** Close a document (its loading task); failures are logged by pdf.js and don't stop later opens. */
  destroy(task: Destroyable): Promise<void> {
    const done: Promise<void> = task
      .destroy()
      .catch(() => undefined)
      .finally(() => this.closing.delete(done));
    this.closing.add(done);
    return done;
  }

  /** Start opening a document once no other is being closed (or after waiting `maxWaitMs`). */
  async open<T>(start: () => T): Promise<T> {
    if (!this.closing.size) return start();
    let timedOut = false;
    const timeout = this.sleep(this.maxWaitMs).then(() => (timedOut = true));
    while (this.closing.size && !timedOut) await Promise.race([Promise.all(this.closing), timeout]);
    return start();
  }
}

/** The plugin's: every view and the import share pdf.js's one worker. */
export const pdfTasks = new PdfTasks();
