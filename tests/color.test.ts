import { expect, test } from "vitest";
import { DARK_PAGE, GREEN_PAGE, parseCssColor, resolvePagePalette, SEPIA_PAGE } from "../src/theme/color";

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

const THEME = { bg: [40, 41, 42] as [number, number, number], fg: [200, 201, 202] as [number, number, number] };

test("resolvePagePalette: follow theme is the page as printed in a light theme, the theme's colours in a dark one", () => {
  expect(resolvePagePalette("auto", false, false, THEME)).toBeNull();
  expect(resolvePagePalette("auto", true, false, THEME)).toEqual({ mode: "invert", ...THEME });
});

test("resolvePagePalette: white is the page as printed; sepia and green tint it, whatever the theme", () => {
  for (const dark of [false, true]) {
    expect(resolvePagePalette("white", dark, false, THEME)).toBeNull();
    expect(resolvePagePalette("sepia", dark, false, THEME)).toEqual({ mode: "tint", ...SEPIA_PAGE });
    expect(resolvePagePalette("green", dark, false, THEME)).toEqual({ mode: "tint", ...GREEN_PAGE });
  }
  expect(SEPIA_PAGE).toEqual({ bg: [0xf4, 0xec, 0xd8], fg: [0x5b, 0x46, 0x36] });
  expect(GREEN_PAGE.bg).toEqual([0xc7, 0xed, 0xcc]);
});

test("resolvePagePalette: dark uses a dark theme's colours, and dark colours of its own in a light theme", () => {
  expect(resolvePagePalette("dark", true, false, THEME)).toEqual({ mode: "invert", ...THEME });
  expect(resolvePagePalette("dark", false, false, { bg: [255, 255, 255], fg: [34, 34, 34] })).toEqual({ mode: "invert", ...DARK_PAGE });
});

test("resolvePagePalette: a paper set to its original colours is never recoloured", () => {
  for (const choice of ["auto", "white", "sepia", "green", "dark"] as const) expect(resolvePagePalette(choice, true, true, THEME)).toBeNull();
});
