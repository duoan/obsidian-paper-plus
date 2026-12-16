import { expect, test } from "vitest";
import { textBoxIsEmpty, textBoxRect } from "../src/annotations/textBoxGeometry";

test("a new text box hangs from the tap point: 200 points wide, one line tall", () => {
  expect(textBoxRect(100, 700, 14)).toEqual([100, 680.4, 300, 700]);
  expect(textBoxRect(50, 400, 20)).toEqual([50, 372, 250, 400]);
});

test("a text box with only spaces or line breaks counts as empty", () => {
  expect(textBoxIsEmpty(undefined)).toBe(true);
  expect(textBoxIsEmpty("")).toBe(true);
  expect(textBoxIsEmpty("  \n")).toBe(true);
  expect(textBoxIsEmpty("a")).toBe(false);
});

test("a text box stays on the page: it shifts left rather than run off the right edge", () => {
  expect(textBoxRect(500, 700, 14, [0, 0, 612, 792])).toEqual([412, 680.4, 612, 700]);
  expect(textBoxRect(-10, 700, 14, [0, 0, 612, 792])).toEqual([0, 680.4, 200, 700]);
});
