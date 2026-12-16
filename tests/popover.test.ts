import { expect, test } from "vitest";
import { popoverPosition } from "../src/reader/popoverPosition";

const host = { left: 100, top: 50, width: 800, height: 600 };

test("a popover opens under its button, left edges aligned, in the host's coordinates", () => {
  expect(popoverPosition({ left: 300, top: 80, bottom: 104 }, host, { width: 200, height: 150 })).toEqual({ left: 200, top: 58 });
});

test("it stays inside the host on the right", () => {
  expect(popoverPosition({ left: 850, top: 80, bottom: 104 }, host, { width: 200, height: 150 })).toEqual({ left: 592, top: 58 });
});

test("it opens above the button when there's no room below", () => {
  expect(popoverPosition({ left: 300, top: 560, bottom: 584 }, host, { width: 200, height: 150 })).toEqual({ left: 200, top: 356 });
});

test("a popover taller than the host is pinned to its top", () => {
  expect(popoverPosition({ left: 300, top: 80, bottom: 104 }, host, { width: 200, height: 900 })).toEqual({ left: 200, top: 8 });
});
