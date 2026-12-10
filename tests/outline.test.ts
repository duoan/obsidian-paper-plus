import { expect, test } from "vitest";
import { flattenOutline } from "../src/reader/outline";

test("flattenOutline lists nested entries depth-first with their depth", () => {
  expect(
    flattenOutline([
      { title: "1 Intro", dest: "s1", items: [{ title: "1.1 A", dest: "s11", items: [] }] },
      { title: "2 Method", dest: [{ num: 4, gen: 0 }, { name: "XYZ" }, 0, 700, null], items: [] },
    ]),
  ).toEqual([
    { title: "1 Intro", dest: "s1", depth: 0 },
    { title: "1.1 A", dest: "s11", depth: 1 },
    { title: "2 Method", dest: [{ num: 4, gen: 0 }, { name: "XYZ" }, 0, 700, null], depth: 0 },
  ]);
});

test("flattenOutline handles a missing outline", () => {
  expect(flattenOutline(null)).toEqual([]);
});
