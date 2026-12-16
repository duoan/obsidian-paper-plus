import { expect, test } from "vitest";
import type { Annotation } from "../src/annotations/model";
import { annotationToMarkdown } from "../src/annotations/single";

const base = { ts: 1, created: 1, author: "mac-0000", color: "#ffd400", page: 3, rects: [[72, 700, 300, 712]] as Annotation["rects"] };
const link = "[[paper.pdf#page=3&ann=x|p.3]]";

test("a highlight is a quote callout with its link, then its comment", () => {
  const md = annotationToMarkdown({ ...base, id: "h", kind: "highlight", quote: "first line\nsecond line", comment: "why?" }, { link });
  expect(md).toBe("> [!quote] [[paper.pdf#page=3&ann=x|p.3]]\n> first line\n> second line\n\nwhy?");
});

test("an underline without a comment is just the callout", () => {
  expect(annotationToMarkdown({ ...base, id: "u", kind: "underline", quote: "recurrent" }, { link })).toBe("> [!quote] [[paper.pdf#page=3&ann=x|p.3]]\n> recurrent");
});

test("a note or a text box is its text and the link", () => {
  expect(annotationToMarkdown({ ...base, id: "n", kind: "note", comment: "Check eq. 2" }, { link })).toBe("Check eq. 2 [[paper.pdf#page=3&ann=x|p.3]]");
  expect(annotationToMarkdown({ ...base, id: "t", kind: "text", comment: "Key idea", fontSize: 14 }, { link })).toBe("Key idea [[paper.pdf#page=3&ann=x|p.3]]");
});

test("an area is its image and the link, then its comment", () => {
  const md = annotationToMarkdown({ ...base, id: "i", kind: "image", comment: "the model" }, { link, image: "d/k/images/i.png" });
  expect(md).toBe("![[d/k/images/i.png]]\n[[paper.pdf#page=3&ann=x|p.3]]\n\nthe model");
});
