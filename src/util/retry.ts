import { windowTimers, type Timers } from "./timers";

/** Call `fn` until it returns something other than null, waiting `delays[i]` ms before retry i. */
export async function retryWhileNull<T>(fn: () => Promise<T | null>, delays: readonly number[], timers: Timers = windowTimers): Promise<T | null> {
  for (let attempt = 0; ; attempt++) {
    const value = await fn();
    if (value !== null) return value;
    const delay = delays[attempt];
    if (delay === undefined) return null;
    await new Promise<void>((resolve) => timers.set(resolve, delay));
  }
}
