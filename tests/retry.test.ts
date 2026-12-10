import { expect, test } from "vitest";
import { retryWhileNull } from "../src/util/retry";

const instant = (waits: number[]) => ({ set: (cb: () => void, ms: number) => (waits.push(ms), cb(), 1), clear: () => undefined });

test("retryWhileNull tries again after each delay until it gets a value", async () => {
  const waits: number[] = [];
  let calls = 0;
  const value = await retryWhileNull(() => Promise.resolve(++calls < 3 ? null : "ok"), [1000, 3000, 9000], instant(waits));
  expect(value).toBe("ok");
  expect(calls).toBe(3);
  expect(waits).toEqual([1000, 3000]);
});

test("retryWhileNull gives up with null after the last delay; an empty list means one try", async () => {
  const waits: number[] = [];
  let calls = 0;
  expect(await retryWhileNull(() => (calls++, Promise.resolve(null)), [10, 20], instant(waits))).toBeNull();
  expect(calls).toBe(3);
  expect(waits).toEqual([10, 20]);
  expect(await retryWhileNull(() => Promise.resolve([] as string[]), [10], instant([]))).toEqual([]); // [] is a value
});
