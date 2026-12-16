import { expect, test } from "vitest";
import { filterAnnotations } from "../src/annotations/filter";
import type { Annotation } from "../src/annotations/model";

const base = { ts: 1, created: 1, author: "mac-0000", color: "#ffd400" };
const a = (over: Partial<Annotation> & Pick<Annotation, "id" | "kind" | "page" | "rects">): Annotation => ({ ...base, ...over });

const list: Annotation[] = [
  a({ id: "h2", kind: "highlight", page: 2, rects: [[72, 600, 300, 612]], quote: "multi-head", comment: "Attention heads" }),
  a({ id: "h1", kind: "highlight", page: 1, rects: [[72, 700, 300, 712]], quote: "sequence transduction" }),
  a({ id: "u1", kind: "underline", page: 1, rects: [[72, 600, 300, 612]], quote: "recurrent", color: "#ff6666" }),
  a({ id: "i1", kind: "image", page: 3, rects: [[100, 500, 300, 700]], color: "#2ea8e5" }),
  a({ id: "t1", kind: "text", page: 3, rects: [[100, 300, 300, 320]], comment: "self-ATTENTION only", color: "#ff6666" }),
  { id: "gone", ts: 2, deleted: true } as Annotation,
];
const none = { query: "", colors: new Set<string>(), kinds: new Set<Annotation["kind"]>() };
const ids = (xs: Annotation[]) => xs.map((x) => x.id);

test("with no filter, every live annotation in reading order", () => {
  expect(ids(filterAnnotations(list, none))).toEqual(["h1", "u1", "h2", "i1", "t1"]);
});

test("search matches quotes, comments and text, ignoring case", () => {
  expect(ids(filterAnnotations(list, { ...none, query: "attention" }))).toEqual(["h2", "t1"]);
  expect(ids(filterAnnotations(list, { ...none, query: "  Recurrent " }))).toEqual(["u1"]);
});

test("colors and kinds narrow the list; together they both apply", () => {
  expect(ids(filterAnnotations(list, { ...none, colors: new Set(["#ff6666"]) }))).toEqual(["u1", "t1"]);
  expect(ids(filterAnnotations(list, { ...none, kinds: new Set(["image"]) }))).toEqual(["i1"]);
  expect(ids(filterAnnotations(list, { ...none, colors: new Set(["#ff6666"]), kinds: new Set(["text"]) }))).toEqual(["t1"]);
  expect(ids(filterAnnotations(list, { ...none, colors: new Set(["#FF6666"]) }))).toEqual(["u1", "t1"]);
});
