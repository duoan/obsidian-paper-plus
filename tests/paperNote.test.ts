import { expect, test } from "vitest";
import { minimalPaperNote } from "../src/library/noteTemplate";
import { autoNamed } from "../src/library/sanitize";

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

test("autoNamed: the names Paper Plus gives a note before it knows the paper", () => {
  expect(autoNamed("2401.04088", "2401.04088", "2401.04088")).toBe(true); // named after the PDF file
  expect(autoNamed("mixtral paper - final", "mixtral paper: final", "mixtral-paper-final")).toBe(true); // sanitized file name
  expect(autoNamed("2401.04088 2", "2401.04088", "2401.04088")).toBe(true); // " 2" added to avoid a clash
  expect(autoNamed("doi-10.1162-neco", "lstm", "doi-10.1162-neco")).toBe(true); // named after the key
});

test("autoNamed: a note the user renamed keeps its name", () => {
  expect(autoNamed("Mixtral notes", "2401.04088", "2401.04088")).toBe(false);
  expect(autoNamed("2401.04088 review", "2401.04088", "2401.04088")).toBe(false);
  expect(autoNamed("Mixtral of Experts", "2401.04088", "2401.04088")).toBe(false);
});
