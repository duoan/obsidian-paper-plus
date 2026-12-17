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

  /** Close a document (its loading task); failures are logged by pdf.js and don't stop later opens. */
  destroy(task: Destroyable): Promise<void> {
    const done: Promise<void> = task
      .destroy()
      .catch(() => undefined)
      .finally(() => this.closing.delete(done));
    this.closing.add(done);
    return done;
  }

  /** Start opening a document once no other is being closed. */
  async open<T>(start: () => T): Promise<T> {
    while (this.closing.size) await Promise.all(this.closing);
    return start();
  }
}

/** The plugin's: every view and the import share pdf.js's one worker. */
export const pdfTasks = new PdfTasks();
