/**
 * The papers whose summary is being written, by paper key. A paper gets one run at a time, so a double click on
 * the reader's summary button, or the command while that run is going, can't start a second (paid) one.
 */
export class SummaryRuns {
  private readonly running = new Set<string>();

  /** `onChange` is called when a paper's run starts and when it ends, so buttons can show it. */
  constructor(private readonly onChange: (key: string) => void = () => undefined) {}

  isRunning(key: string): boolean {
    return this.running.has(key);
  }

  /**
   * Runs `fn` for the paper, unless its run is already going: then `fn` isn't called and this resolves false.
   * The paper counts as running from this call (before `fn` starts) until `fn` settles, whether it works or throws.
   */
  async run(key: string, fn: () => Promise<void>): Promise<boolean> {
    if (this.running.has(key)) return false;
    this.running.add(key);
    try {
      this.onChange(key);
      await fn();
      return true;
    } finally {
      this.running.delete(key);
      this.onChange(key);
    }
  }
}

/** The reader's summary button: off until the reader knows the PDF's paper (as the command is), busy while it runs. */
export function summaryButtonState(key: string | null | undefined, runs: SummaryRuns): "off" | "busy" | "ready" {
  if (!key) return "off";
  return runs.isRunning(key) ? "busy" : "ready";
}
