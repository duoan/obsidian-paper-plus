import { expect, test } from "vitest";
import { minimalPaperNote } from "../src/library/noteTemplate";

test("minimal paper note has quoted frontmatter and the annotations block", () => {
  const md = minimalPaperNote({ key: "1706.03762", title: 'Attention: "All" You Need', pdfPath: "Papers/pdf/1706.03762.pdf", date: "2026-12-10" });
  expect(md).toBe(
    [
      "---",
      'pp-key: "1706.03762"',
      'title: "Attention: \\"All\\" You Need"',
      'pdf: "[[Papers/pdf/1706.03762.pdf]]"',
      "tags:",
      "  - paper",
      "status: reading",
      "added: 2026-12-10",
      "---",
      "",
      "## Annotations",
      "",
      "```paper-plus",
      "annotations",
      "```",
      "",
    ].join("\n"),
  );
});
