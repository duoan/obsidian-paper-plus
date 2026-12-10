import { expect, test } from "vitest";
import { placePreview, previewArrow, previewScroll } from "../src/citations/previewLayout";

const host = { width: 1000, height: 800 };
const size = { width: 400, height: 300 };

const page = { width: 900, height: 1200 };

test("placePreview: beside the link on the side with more room, as wide as that room allows, level with the link", () => {
  expect(placePreview({ left: 100, top: 400, width: 20, height: 14 }, host, page)).toEqual({ left: 128, top: 207, width: 864, height: 400, side: "right" });
  expect(placePreview({ left: 700, top: 400, width: 20, height: 14 }, host, page)).toEqual({ left: 8, top: 207, width: 684, height: 400, side: "left" });
});

test("placePreview: never wider or taller than the page", () => {
  expect(placePreview({ left: 100, top: 400, width: 20, height: 14 }, host, { width: 500, height: 250 })).toEqual({ left: 128, top: 282, width: 500, height: 250, side: "right" });
});

test("placePreview: below the link when neither side has room for a useful window, above when below has none", () => {
  const narrow = { width: 600, height: 800 };
  expect(placePreview({ left: 290, top: 100, width: 20, height: 14 }, narrow, page)).toEqual({ left: 8, top: 122, width: 584, height: 400, side: "below" });
  expect(placePreview({ left: 290, top: 600, width: 20, height: 14 }, narrow, page)).toEqual({ left: 8, top: 192, width: 584, height: 400, side: "above" });
});

test("placePreview: stays inside the reader near its edges", () => {
  expect(placePreview({ left: 100, top: 5, width: 20, height: 14 }, host, page).top).toBe(8);
  expect(placePreview({ left: 100, top: 790, width: 20, height: 14 }, host, page).top).toBe(392);
});

test("placePreview: on a reader too small for any side it covers the link", () => {
  expect(placePreview({ left: 240, top: 190, width: 20, height: 14 }, { width: 500, height: 400 }, page)).toEqual({ left: 8, top: 72, width: 484, height: 320, side: "over" });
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
