import { expect, test } from "vitest";
import { placePreview, previewScroll, previewSize } from "../src/citations/previewLayout";

const host = { width: 1000, height: 800 };
const size = { width: 400, height: 300 };

test("previewSize: a share of the reader, never more than the page", () => {
  expect(previewSize({ width: 900, height: 1200 }, host)).toEqual({ width: 600, height: 360 });
  expect(previewSize({ width: 500, height: 250 }, host)).toEqual({ width: 500, height: 250 });
});

test("previewSize: a narrow reader still gets a usable window, inside the reader", () => {
  expect(previewSize({ width: 900, height: 1200 }, { width: 400, height: 300 })).toEqual({ width: 384, height: 284 });
});

test("placePreview: to the right of the link when there is room, centred on it", () => {
  const link = { left: 100, top: 400, width: 20, height: 14 };
  expect(placePreview(link, host, size)).toEqual({ left: 128, top: 257 });
});

test("placePreview: to the left when the right has no room", () => {
  const link = { left: 700, top: 400, width: 20, height: 14 };
  expect(placePreview(link, host, size)).toEqual({ left: 292, top: 257 });
});

test("placePreview: below when neither side has room, above when below has none", () => {
  const wide = { width: 700, height: 300 };
  expect(placePreview({ left: 450, top: 100, width: 20, height: 14 }, host, wide)).toEqual({ left: 292, top: 122 });
  expect(placePreview({ left: 450, top: 600, width: 20, height: 14 }, host, wide)).toEqual({ left: 292, top: 292 });
});

test("placePreview: stays inside the reader near its edges", () => {
  expect(placePreview({ left: 100, top: 5, width: 20, height: 14 }, host, size).top).toBe(8);
  expect(placePreview({ left: 100, top: 790, width: 20, height: 14 }, host, size).top).toBe(492);
});

test("previewScroll: the destination sits near the window's top-left", () => {
  expect(previewScroll({ x: 300, y: 500 }, { width: 900, height: 1200 }, size)).toEqual({ left: 276, top: 476 });
});

test("previewScroll: a destination near the page's end shows the end of the page", () => {
  expect(previewScroll({ x: 850, y: 1150 }, { width: 900, height: 1200 }, size)).toEqual({ left: 500, top: 900 });
});

test("previewScroll: a destination without a point shows the page from its top-left", () => {
  expect(previewScroll({ x: null, y: null }, { width: 900, height: 1200 }, size)).toEqual({ left: 0, top: 0 });
});
