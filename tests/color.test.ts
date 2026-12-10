import { expect, test } from "vitest";
import { parseCssColor, resolveDarkMode } from "../src/theme/color";

test("parseCssColor reads rgb(), rgba() and hex", () => {
  expect(parseCssColor("rgb(30, 30, 30)")).toEqual([30, 30, 30]);
  expect(parseCssColor("rgba(10, 20, 30, 0.5)")).toEqual([10, 20, 30]);
  expect(parseCssColor("rgb(10 20 30 / 50%)")).toEqual([10, 20, 30]);
  expect(parseCssColor("#1e1e1e")).toEqual([30, 30, 30]);
  expect(parseCssColor("  #fff ")).toEqual([255, 255, 255]);
});

test("parseCssColor rejects what it can't resolve", () => {
  expect(parseCssColor("var(--x)")).toBeNull();
  expect(parseCssColor("")).toBeNull();
  expect(parseCssColor("#12")).toBeNull();
});

test("resolveDarkMode follows the setting, the theme and the per-paper override", () => {
  expect(resolveDarkMode("auto", true, false)).toBe(true);
  expect(resolveDarkMode("auto", false, false)).toBe(false);
  expect(resolveDarkMode("dark", false, false)).toBe(true);
  expect(resolveDarkMode("dark", true, true)).toBe(false);
  expect(resolveDarkMode("light", true, false)).toBe(false);
});
