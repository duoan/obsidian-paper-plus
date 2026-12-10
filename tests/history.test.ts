import { expect, test } from "vitest";
import { NavigationHistory } from "../src/reader/history";

test("back returns the last pushed location and forward undoes it", () => {
  const h = new NavigationHistory(2);
  h.push({ page: 1, yRatio: 0 });
  h.push({ page: 3, yRatio: 0.5 });
  expect(h.back({ page: 9, yRatio: 0 })).toEqual({ page: 3, yRatio: 0.5 });
  expect(h.canForward).toBe(true);
  expect(h.forward({ page: 3, yRatio: 0.5 })).toEqual({ page: 9, yRatio: 0 });
  expect(h.canForward).toBe(false);
});

test("push drops the oldest entry past capacity and clears forward", () => {
  const h = new NavigationHistory(2);
  h.push({ page: 1, yRatio: 0 });
  h.push({ page: 2, yRatio: 0 });
  h.back({ page: 7, yRatio: 0 });
  h.push({ page: 4, yRatio: 0 });
  h.push({ page: 5, yRatio: 0 });
  h.push({ page: 6, yRatio: 0 });
  expect(h.canForward).toBe(false);
  expect(h.back({ page: 8, yRatio: 0 })?.page).toBe(6);
  expect(h.back({ page: 6, yRatio: 0 })?.page).toBe(5);
  expect(h.back({ page: 5, yRatio: 0 })).toBeNull();
  expect(h.canBack).toBe(false);
});

test("empty history has nowhere to go", () => {
  const h = new NavigationHistory();
  expect(h.canBack).toBe(false);
  expect(h.back({ page: 1, yRatio: 0 })).toBeNull();
  expect(h.forward({ page: 1, yRatio: 0 })).toBeNull();
});

test("clear empties both directions", () => {
  const h = new NavigationHistory();
  h.push({ page: 1, yRatio: 0 });
  h.back({ page: 2, yRatio: 0 });
  h.clear();
  expect(h.canBack).toBe(false);
  expect(h.canForward).toBe(false);
});
