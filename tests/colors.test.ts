import { expect, test } from "vitest";
import { colorName } from "../src/annotations/colors";
import { DEFAULT_PALETTE } from "../src/settings";

test("Zotero's eight colors have words", () => {
  const palette = [...DEFAULT_PALETTE];
  expect(palette.map((c) => colorName(c.color, palette))).toEqual(["yellow", "red", "green", "blue", "purple", "magenta", "orange", "gray"]);
});

test("a label wins over the word, and an unknown color is its hex digits", () => {
  const palette = [{ color: "#f19837", name: "Method" }];
  expect(colorName("#F19837", palette)).toBe("Method");
  expect(colorName("#123456", palette)).toBe("123456");
});
