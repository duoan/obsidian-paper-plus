import { expect, test } from "vitest";
import { PageInit, settleWithin } from "../src/reader/pageInit";
import type { Timers } from "../src/util/timers";

const manualTimers = () => {
  const due: (() => void)[] = [];
  const timers: Timers = { set: (cb) => due.push(cb), clear: () => {} };
  return { timers, fire: () => due.splice(0).forEach((cb) => cb()) };
};

const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
};

/** Lets pending promise callbacks run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

const track = <T>(p: Promise<T>) => {
  const s = { done: false };
  void p.then(() => (s.done = true));
  return s;
};

test("pdf.js fetches every page once the first page has rendered, until pagesloaded", () => {
  const init = new PageInit();
  expect(init.fetching).toBe(false);
  init.loading();
  init.started(false);
  expect(init.fetching).toBe(false);
  init.pageRendered();
  expect(init.fetching).toBe(true);
  init.pagesLoaded();
  expect(init.fetching).toBe(false);
});

test("a hidden viewer fetches every page at once", () => {
  const init = new PageInit();
  init.loading();
  init.started(true);
  expect(init.fetching).toBe(true);
});

test("clearing the viewer stops it, and late events from the cleared document are ignored", () => {
  const init = new PageInit();
  init.loading();
  init.started(false);
  init.cleared();
  init.pageRendered();
  init.started(true);
  expect(init.fetching).toBe(false);
});

test("settle returns at once when pdf.js isn't fetching", async () => {
  const init = new PageInit();
  const { timers } = manualTimers();
  await expect(init.settle(() => new Promise(() => {}), 1000, timers)).resolves.toBeUndefined();
  init.loading();
  init.started(false); // first page not rendered yet: the fetch-every-page step hasn't started
  await expect(init.settle(() => new Promise(() => {}), 1000, timers)).resolves.toBeUndefined();
});

test("settle waits for pagesinit, then for the pages if pdf.js started fetching them", async () => {
  const init = new PageInit();
  const { timers } = manualTimers();
  const pages = deferred();
  init.loading();
  const s = track(init.settle(() => pages.promise, 1000, timers));
  await flush();
  expect(s.done).toBe(false);
  init.started(true); // hidden: fetching every page now
  await flush();
  expect(s.done).toBe(false);
  pages.resolve();
  await flush();
  expect(s.done).toBe(true);
});

test("settle stops waiting when the document fails to open", async () => {
  const init = new PageInit();
  const { timers } = manualTimers();
  const pages = deferred();
  init.loading();
  const s = track(init.settle(() => pages.promise, 1000, timers));
  pages.reject(new Error("Invalid PDF structure"));
  await flush();
  expect(s.done).toBe(true);
});

test("settle gives up after the time limit", async () => {
  const init = new PageInit();
  const { timers, fire } = manualTimers();
  init.loading();
  const s = track(init.settle(() => new Promise(() => {}), 1000, timers));
  await flush();
  fire();
  await flush();
  expect(s.done).toBe(true);
});

test("settleWithin waits for the promise, gives up after the time limit, and ignores a rejection", async () => {
  const { timers, fire } = manualTimers();
  const p = deferred();
  const a = track(settleWithin(p.promise, 1000, timers));
  await flush();
  expect(a.done).toBe(false);
  p.resolve();
  await flush();
  expect(a.done).toBe(true);
  const b = track(settleWithin(new Promise(() => {}), 1000, timers));
  fire();
  await flush();
  expect(b.done).toBe(true);
  await expect(settleWithin(Promise.reject(new Error("x")), 1000, timers)).resolves.toBeUndefined();
  await expect(settleWithin(null, 1000, timers)).resolves.toBeUndefined();
});
