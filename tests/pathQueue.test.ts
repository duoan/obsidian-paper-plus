import { expect, test } from "vitest";
import { PathQueue } from "../src/annotations/pathQueue";

const later = () => {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

test("jobs for one file run one after another, in order, however slow the first (a trash then a write)", async () => {
  const q = new PathQueue();
  const log: string[] = [];
  const slow = later();
  const trash = q.run("a.png", async () => {
    log.push("trash start");
    await slow.promise;
    log.push("trash end");
  });
  const write = q.run("a.png", async () => {
    log.push("write");
  });
  await new Promise((r) => setTimeout(r, 0));
  expect(log).toEqual(["trash start"]);
  slow.resolve();
  await Promise.all([trash, write]);
  expect(log).toEqual(["trash start", "trash end", "write"]);
});

test("a failed job doesn't stop the next one for that file", async () => {
  const q = new PathQueue();
  const failed = q.run("a.png", () => Promise.reject(new Error("disk")));
  let ran = false;
  await q.run("a.png", async () => {
    ran = true;
  });
  await expect(failed).rejects.toThrow("disk");
  expect(ran).toBe(true);
});

test("jobs for different files don't wait for each other", async () => {
  const q = new PathQueue();
  const slow = later();
  void q.run("a.png", () => slow.promise);
  let ran = false;
  await q.run("b.png", async () => {
    ran = true;
  });
  expect(ran).toBe(true);
  slow.resolve();
});
