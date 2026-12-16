import { expect, test } from "vitest";
import { cornerEdges, dragRect, MOVE, pageBounds } from "../src/annotations/dragRect";

const page: [number, number, number, number] = [0, 0, 100, 100];

test("moving shifts the whole rect by the drag", () => {
  expect(dragRect([10, 10, 30, 30], MOVE, 5, -3, page, 4)).toEqual([15, 7, 35, 27]);
});

test("a move stops at the page's edges, keeping the rect's size", () => {
  expect(dragRect([10, 10, 30, 30], MOVE, 200, -50, page, 4)).toEqual([80, 0, 100, 20]);
});

test("dragging a corner moves only that corner's two edges", () => {
  expect(dragRect([10, 10, 30, 30], { x1: false, y1: false, x2: true, y2: true }, 10, 5, page, 4)).toEqual([10, 10, 40, 35]);
});

test("a corner dragged past the opposite one flips the rect", () => {
  expect(dragRect([10, 10, 30, 30], { x1: false, y1: false, x2: true, y2: false }, -30, 0, page, 4)).toEqual([0, 10, 10, 30]);
});

test("resizing keeps the minimum size, and stops at the page's edges", () => {
  expect(dragRect([10, 10, 30, 30], { x1: false, y1: false, x2: true, y2: false }, -19, 0, page, 4)).toEqual([10, 10, 14, 30]);
  expect(dragRect([10, 10, 30, 30], { x1: false, y1: false, x2: true, y2: false }, 200, 0, page, 4)).toEqual([10, 10, 100, 30]);
});

test("cornerEdges: the PDF corner nearest the handle (whatever the page's rotation)", () => {
  expect(cornerEdges([10, 10, 30, 30], [29, 31])).toEqual({ x1: false, y1: false, x2: true, y2: true });
  expect(cornerEdges([10, 10, 30, 30], [9, 11])).toEqual({ x1: true, y1: true, x2: false, y2: false });
});

test("pageBounds: the page box in PDF space, from its viewport (rotated too)", () => {
  // 612×792 page at scale 1, PDF y up: [1,0,0,-1,0,792].
  expect(pageBounds({ width: 612, height: 792, transform: [1, 0, 0, -1, 0, 792] })).toEqual([0, 0, 612, 792]);
  // Rotated 90°: [0,1,1,0,0,0], the viewport is 792×612.
  expect(pageBounds({ width: 792, height: 612, transform: [0, 1, 1, 0, 0, 0] })).toEqual([0, 0, 612, 792]);
});
