/** Injectable timers (window timers in Obsidian; tests pass their own). */
export interface Timers {
  set(cb: () => void, ms: number): number;
  clear(handle: number | undefined): void;
}

export const windowTimers: Timers = {
  set: (cb, ms) => window.setTimeout(cb, ms),
  clear: (handle) => window.clearTimeout(handle),
};
