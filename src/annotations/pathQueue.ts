/** Jobs on one file (an area's image: write, rewrite, trash) run one after another, in the order they were asked for. */
export class PathQueue {
  private readonly tails = new Map<string, Promise<void>>();

  run(path: string, job: () => Promise<void>): Promise<void> {
    const before = this.tails.get(path) ?? Promise.resolve();
    // A failed job is its caller's to handle; the next one runs anyway.
    const result = before.catch(() => undefined).then(job);
    const tail = result.catch(() => undefined);
    this.tails.set(path, tail);
    void tail.then(() => {
      if (this.tails.get(path) === tail) this.tails.delete(path);
    });
    return result;
  }
}
