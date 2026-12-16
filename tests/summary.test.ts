import { expect, test } from "vitest";
import type { Annotation } from "../src/annotations/model";
import { annotationsToMarkdown } from "../src/annotations/summary";

const base = { ts: 1, created: 1, author: "mac-0000", color: "#ffd400" };
const a = (over: Partial<Annotation> & Pick<Annotation, "id" | "kind" | "page" | "rects">): Annotation => ({ ...base, ...over });
const link = (x: Annotation) => `[[p.pdf#page=${x.page}&ann=${x.id}|p.${x.page}]]`;
const image = (x: Annotation) => `d/k/images/${x.id}.png`;

test("groups by page, top to bottom, with quotes, comments and links", () => {
  const md = annotationsToMarkdown(
    [
      a({ id: "n1", kind: "note", page: 3, rects: [[500, 700, 516, 716]], comment: "Check eq. 2" }),
      a({ id: "u1", kind: "underline", page: 1, rects: [[72, 600, 300, 612]], quote: "lower line" }),
      a({ id: "h1", kind: "highlight", page: 1, rects: [[72, 700, 300, 712]], quote: "top line", comment: "why?\nsecond line" }),
    ],
    { link, image },
  );
  expect(md).toBe(
    [
      "**Page 1**",
      "- ==top line== [[p.pdf#page=1&ann=h1|p.1]]",
      "    - why?",
      "    - second line",
      "- <u>lower line</u> [[p.pdf#page=1&ann=u1|p.1]]",
      "",
      "**Page 3**",
      "- **Note:** Check eq. 2 [[p.pdf#page=3&ann=n1|p.3]]",
      "",
    ].join("\n"),
  );
});

test("an empty list gives an empty string; == in quotes can't break the highlight", () => {
  expect(annotationsToMarkdown([], { link, image })).toBe("");
  const md = annotationsToMarkdown([a({ id: "h", kind: "highlight", page: 2, rects: [[0, 0, 1, 1]], quote: "a == b" })], { link, image });
  expect(md).toContain("==a ＝＝ b==");
});

test("a text box reads like a note: its first line, then the rest as sub-items", () => {
  const md = annotationsToMarkdown([a({ id: "t1", kind: "text", page: 2, rects: [[100, 680, 300, 700]], comment: "Key idea\nsee §3", fontSize: 14 })], { link, image });
  expect(md).toBe(["**Page 2**", "- **Text:** Key idea [[p.pdf#page=2&ann=t1|p.2]]", "    - see §3", ""].join("\n"));
});

test("an area shows its image, its link, then its comment", () => {
  const md = annotationsToMarkdown([a({ id: "i1", kind: "image", page: 4, rects: [[100, 500, 300, 700]], comment: "the model" })], { link, image });
  expect(md).toBe(["**Page 4**", "- ![[d/k/images/i1.png]] [[p.pdf#page=4&ann=i1|p.4]]", "    - the model", ""].join("\n"));
});
