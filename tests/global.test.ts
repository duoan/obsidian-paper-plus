import { expect, test } from "vitest";
import { withGlobalRestored } from "../src/util/global";

test("restores existing value", () => {
  const g: Record<string, unknown> = { pdfjsLib: "obsidian" };
  const r = withGlobalRestored("pdfjsLib", () => { g.pdfjsLib = "ours"; return 1; }, g);
  expect(r).toBe(1);
  expect(g.pdfjsLib).toBe("obsidian");
});

test("deletes when absent before", () => {
  const g: Record<string, unknown> = {};
  withGlobalRestored("pdfjsLib", () => { g.pdfjsLib = "ours"; }, g);
  expect("pdfjsLib" in g).toBe(false);
});

test("restores even if load throws", () => {
  const g: Record<string, unknown> = { pdfjsLib: 1 };
  expect(() => withGlobalRestored("pdfjsLib", () => { g.pdfjsLib = 2; throw new Error("x"); }, g)).toThrow("x");
  expect(g.pdfjsLib).toBe(1);
});
