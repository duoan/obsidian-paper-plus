import { expect, test } from "vitest";
import { decodeAnnotations, encodeAnnotations } from "../src/annotations/codec";
import type { Annotation } from "../src/annotations/model";

const ctx = {
  pdfPath: "Papers/pdf/1706.03762.pdf",
  paperKey: "1706.03762",
  deviceId: "mac-3f9a",
  colorName: (c: string) => (c === "#ffd400" ? "yellow" : c.replace("#", "")),
  imagePath: (a: Annotation) => `Papers/_data/1706.03762/images/${a.id}.png`,
};

const hl: Annotation = {
  id: "k3j2abcd",
  ts: 1765300000000,
  created: 1765300000000,
  author: "mac-3f9a",
  kind: "highlight",
  page: 3,
  rects: [[72.5, 600.25, 300, 612]],
  color: "#ffd400",
  quote: "The dominant sequence transduction models are based on complex recurrent networks.",
  comment: "my comment",
};
const ul: Annotation = { ...hl, id: "ul000001", kind: "underline", page: 1, rects: [[72, 700, 200, 710], [72, 688, 150, 698]], color: "#2ea8e5", comment: undefined };
const note: Annotation = { ...hl, id: "note0001", kind: "note", page: 3, rects: [[500, 700, 516, 716]], quote: undefined, comment: "Check eq. 2" };
const tomb: Annotation = { id: "gone0001", ts: 1765300000999, deleted: true } as Annotation;

const strip = (a: Annotation): Annotation => JSON.parse(JSON.stringify(a)) as Annotation;

test("round-trips highlights, underlines, notes and tombstones", () => {
  const text = encodeAnnotations([hl, ul, note, tomb], ctx);
  const back = decodeAnnotations(text);
  expect(back.map((a) => a.id).sort()).toEqual(["gone0001", "k3j2abcd", "note0001", "ul000001"]);
  for (const a of [hl, ul, note, tomb]) expect(back.find((b) => b.id === a.id)).toEqual(strip(a));
});

test("encodes a readable callout with a deep link, quote and comment", () => {
  const text = encodeAnnotations([hl], ctx);
  expect(text).toContain("pp-data: annotations");
  expect(text).toContain(`pp-key: "1706.03762"`); // quoted: unquoted YAML would read it as a number
  expect(text).toContain("device: mac-3f9a");
  expect(text).toContain("> [!pp-highlight|yellow] [[Papers/pdf/1706.03762.pdf#page=3&ann=k3j2abcd|p.3]]\n> The dominant sequence");
  expect(text).toContain(">\n> my comment\n> %%pp {");
});

test("tricky comments round-trip exactly", () => {
  const nasty = "line one %% not a comment end %%\n\n> looks like a quote\n{\"a\":1}\n%%pp {\"id\":\"fake\",\"ts\":9}%%\n\ttabbed";
  const a: Annotation = { ...hl, comment: nasty, quote: "quote with %% and\nnewline" };
  const back = decodeAnnotations(encodeAnnotations([a], ctx));
  expect(back).toHaveLength(1);
  expect(back[0]?.comment).toBe(nasty);
  expect(back[0]?.quote).toBe("quote with %% and\nnewline");
});

test("skips garbage and invalid records without throwing", () => {
  const text = [
    "random text",
    "%%pp {not json}%%",
    '%%pp {"ts":5,"kind":"highlight"}%%',
    '%%pp {"id":"x","kind":"highlight"}%%',
    '%%pp {"id":"y","ts":1,"kind":"circle","page":1,"rects":[],"color":"#fff","created":1,"author":"a"}%%',
    encodeAnnotations([hl], ctx),
  ].join("\n\n");
  expect(decodeAnnotations(text).map((a) => a.id)).toEqual(["k3j2abcd"]);
});

test("sorts by page, then top of the page first; tombstones last", () => {
  const top: Annotation = { ...hl, id: "top00001", page: 2, rects: [[72, 700, 100, 710]] };
  const low: Annotation = { ...hl, id: "low00001", page: 2, rects: [[72, 100, 100, 110]] };
  const text = encodeAnnotations([tomb, note, low, top, ul], ctx);
  const order = [...text.matchAll(/"id":"(\w+)"/g)].map((m) => m[1]);
  expect(order).toEqual(["ul000001", "top00001", "low00001", "note0001", "gone0001"]);
});

const text: Annotation = { ...hl, id: "text0001", kind: "text", page: 2, rects: [[100, 680.4, 300, 700]], color: "#ff6666", quote: undefined, comment: "多行\ntext", fontSize: 14 };

test("round-trips a text box with its font size", () => {
  const back = decodeAnnotations(encodeAnnotations([text], ctx));
  expect(back).toEqual([strip(text)]);
});

test("a text box's callout shows its text right under the link", () => {
  expect(encodeAnnotations([text], ctx)).toContain("> [!pp-text|ff6666] [[Papers/pdf/1706.03762.pdf#page=2&ann=text0001|p.2]]\n> 多行\n> text\n> %%pp {");
});

test("a font size that isn't a positive number is dropped", () => {
  const bad = encodeAnnotations([text], ctx).replace('"fontSize":14', '"fontSize":"x"');
  const [back] = decodeAnnotations(bad);
  expect(back?.kind).toBe("text");
  expect(back && "fontSize" in back).toBe(false);
});

const area: Annotation = { ...hl, id: "area0001", kind: "image", page: 4, rects: [[100, 500, 300, 700]], color: "#2ea8e5", quote: undefined, comment: "the model" };

test("an area's callout embeds its image, then its comment", () => {
  const text = encodeAnnotations([area], ctx);
  expect(text).toContain("> [!pp-image|2ea8e5] [[Papers/pdf/1706.03762.pdf#page=4&ann=area0001|p.4]]\n> ![[Papers/_data/1706.03762/images/area0001.png]]\n>\n> the model\n> %%pp {");
  expect(decodeAnnotations(text)).toEqual([strip(area)]);
});
