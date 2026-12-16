import { expect, test } from "vitest";
import { keepOnPage, textBoxIsEmpty, textBoxRect, uprightPage } from "../src/annotations/textBoxGeometry";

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
test("text boxes go on upright pages only: a page turned a quarter or half turn (any way) isn't upright", () => {
  expect(uprightPage(0)).toBe(true);
  expect(uprightPage(360)).toBe(true);
  expect(uprightPage(90)).toBe(false);
  expect(uprightPage(-90)).toBe(false);
  expect(uprightPage(180)).toBe(false);
  expect(uprightPage(270)).toBe(false);
});

test("a text box moved by its grip stays on its page: it stops at each edge (fractions of the page)", () => {
  const pos = { left: 0.5, top: 0.5, width: 0.3, height: 0.02 };
  expect(keepOnPage(pos, 0.9, 0.5)).toEqual({ ...pos, left: 0.7, top: 0.5 });
  expect(keepOnPage(pos, -0.2, 1.3)).toEqual({ ...pos, left: 0, top: 0.98 });
  expect(keepOnPage(pos, 0.2, 0.4)).toEqual({ ...pos, left: 0.2, top: 0.4 });
});
