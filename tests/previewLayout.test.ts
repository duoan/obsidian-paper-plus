import { expect, test } from "vitest";
import { placePreview, previewArrow, previewScroll, previewSize } from "../src/citations/previewLayout";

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
  expect(placePreview(link, host, size)).toEqual({ left: 128, top: 257, side: "right" });
});

test("placePreview: to the left when the right has no room", () => {
  const link = { left: 700, top: 400, width: 20, height: 14 };
  expect(placePreview(link, host, size)).toEqual({ left: 292, top: 257, side: "left" });
});

test("placePreview: below when neither side has room, above when below has none", () => {
  const wide = { width: 700, height: 300 };
  expect(placePreview({ left: 450, top: 100, width: 20, height: 14 }, host, wide)).toEqual({ left: 292, top: 122, side: "below" });
  expect(placePreview({ left: 450, top: 600, width: 20, height: 14 }, host, wide)).toEqual({ left: 292, top: 292, side: "above" });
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

test("placePreview: on a reader too small for any side it covers the link", () => {
  const small = { width: 500, height: 400 };
  expect(placePreview({ left: 240, top: 190, width: 20, height: 14 }, small, { width: 484, height: 384 }).side).toBe("over");
});

test("previewArrow: on the edge facing the link, level with the link's middle", () => {
  const link = { left: 100, top: 400, width: 20, height: 14 };
  expect(previewArrow(link, { left: 128, top: 257, ...size }, "right")).toEqual({ left: 128, top: 407 });
  expect(previewArrow({ ...link, left: 700 }, { left: 292, top: 257, ...size }, "left")).toEqual({ left: 692, top: 407 });
  expect(previewArrow({ left: 450, top: 100, width: 20, height: 14 }, { left: 292, top: 122, width: 700, height: 300 }, "below")).toEqual({ left: 460, top: 122 });
  expect(previewArrow({ left: 450, top: 600, width: 20, height: 14 }, { left: 292, top: 292, width: 700, height: 300 }, "above")).toEqual({ left: 460, top: 592 });
});

test("previewArrow: kept off the preview's rounded corners", () => {
  const link = { left: 100, top: 5, width: 20, height: 14 };
  expect(previewArrow(link, { left: 128, top: 8, ...size }, "right")).toEqual({ left: 128, top: 20 });
});

test("previewArrow: none when the preview covers the link", () => {
  expect(previewArrow({ left: 240, top: 190, width: 20, height: 14 }, { left: 8, top: 8, width: 484, height: 384 }, "over")).toBeNull();
});
