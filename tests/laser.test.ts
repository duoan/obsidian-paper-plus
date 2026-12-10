import { expect, test } from "vitest";
import { laserFrame, type LaserPoint } from "../src/ink/laser";

const p = (x: number, t: number, start = false): LaserPoint => ({ x, y: 0, t, start });

test("laserFrame: while the button is held, the dot stays even when the pointer hasn't moved for a while", () => {
  const frame = laserFrame([p(0, 0, true), p(10, 100)], 3000, { life: 700, holding: true, hover: null });
  expect(frame.head).toEqual({ x: 10, y: 0 });
  expect(frame.segments).toEqual([]); // the old trail has faded
  expect(frame.points).toEqual([p(10, 100)]);
});

test("laserFrame: after release the trail fades out completely", () => {
  const frame = laserFrame([p(0, 0, true), p(10, 100)], 3000, { life: 700, holding: false, hover: null });
  expect(frame).toEqual({ points: [], segments: [], head: null });
});

test("laserFrame: hovering with the laser picked shows the dot without a trail", () => {
  expect(laserFrame([], 50, { life: 700, holding: false, hover: { x: 4, y: 5 } })).toEqual({ points: [], segments: [], head: { x: 4, y: 5 } });
});

test("laserFrame: recent points are joined with fading segments, but not across the start of a new trail", () => {
  const frame = laserFrame([p(0, 900, true), p(10, 950), p(20, 960, true), p(30, 990)], 1000, { life: 700, holding: true, hover: null });
  expect(frame.segments.map((s) => [s.x1, s.x2])).toEqual([[0, 10], [20, 30]]);
  expect(frame.segments[0]!.alpha).toBeLessThan(frame.segments[1]!.alpha);
  expect(frame.head).toEqual({ x: 30, y: 0 });
});
