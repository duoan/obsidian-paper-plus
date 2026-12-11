import { expect, test } from "vitest";
import { SummaryRuns, summaryButtonState } from "../src/ai/summaryRuns";

/** A run that waits until the test lets it finish (or fail). */
function pending() {
  let finish!: () => void;
  let fail!: (e: Error) => void;
  const promise = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return { promise, finish, fail };
}

test("a second run for the same paper is skipped while the first is going, even when started at once", async () => {
  const runs = new SummaryRuns();
  const first = pending();
  let calls = 0;
  const a = runs.run("p1", () => (calls++, first.promise));
  // A double click: the second click comes before the first run has awaited anything.
  const b = runs.run("p1", () => (calls++, Promise.resolve()));
  expect(await b).toBe(false);
  expect(calls).toBe(1);
  expect(runs.isRunning("p1")).toBe(true);
  first.finish();
  expect(await a).toBe(true);
  expect(runs.isRunning("p1")).toBe(false);
  expect(await runs.run("p1", () => (calls++, Promise.resolve()))).toBe(true); // free again once it's done
  expect(calls).toBe(2);
});

test("different papers run side by side", async () => {
  const runs = new SummaryRuns();
  const first = pending();
  const a = runs.run("p1", () => first.promise);
  expect(await runs.run("p2", () => Promise.resolve())).toBe(true);
  expect(runs.isRunning("p1")).toBe(true);
  first.finish();
  await a;
});

test("a run that fails frees its paper and passes the error on", async () => {
  const runs = new SummaryRuns();
  const first = pending();
  const a = runs.run("p1", () => first.promise);
  first.fail(new Error("no note"));
  await expect(a).rejects.toThrow("no note");
  expect(runs.isRunning("p1")).toBe(false);
});

test("onChange fires when a run starts (already marked running) and when it ends", async () => {
  const seen: [string, boolean][] = [];
  const runs: SummaryRuns = new SummaryRuns((key) => seen.push([key, runs.isRunning(key)]));
  const first = pending();
  const a = runs.run("p1", () => first.promise);
  expect(seen).toEqual([["p1", true]]); // before the first await, so a button turns busy on the click itself
  await runs.run("p1", () => Promise.resolve()); // skipped: no change
  expect(seen).toEqual([["p1", true]]);
  first.finish();
  await a;
  expect(seen).toEqual([
    ["p1", true],
    ["p1", false],
  ]);
});

test("the button is off without a paper key, busy while that paper's summary runs, else ready", async () => {
  const runs = new SummaryRuns();
  expect(summaryButtonState(null, runs)).toBe("off");
  expect(summaryButtonState(undefined, runs)).toBe("off");
  expect(summaryButtonState("", runs)).toBe("off");
  expect(summaryButtonState("p1", runs)).toBe("ready");
  const first = pending();
  const a = runs.run("p1", () => first.promise);
  expect(summaryButtonState("p1", runs)).toBe("busy");
  expect(summaryButtonState("p2", runs)).toBe("ready");
  first.finish();
  await a;
  expect(summaryButtonState("p1", runs)).toBe("ready");
});
