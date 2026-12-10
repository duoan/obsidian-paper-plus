import { expect, test } from "vitest";
import { annotatedPath, isAnnotatedCopy } from "../src/export/name";

test("annotatedPath: the copy sits next to the PDF with .annotated before the extension", () => {
  expect(annotatedPath("Papers/pdf/1706.03762.pdf")).toBe("Papers/pdf/1706.03762.annotated.pdf");
  expect(annotatedPath("Scan.PDF")).toBe("Scan.annotated.pdf");
  expect(annotatedPath("a.b/Paper v2.pdf")).toBe("a.b/Paper v2.annotated.pdf");
  // Exporting a copy again writes over that same copy, never x.annotated.annotated.pdf.
  expect(annotatedPath("Papers/pdf/x.annotated.pdf")).toBe("Papers/pdf/x.annotated.pdf");
});

test("isAnnotatedCopy", () => {
  expect(isAnnotatedCopy("Papers/pdf/x.annotated.pdf")).toBe(true);
  expect(isAnnotatedCopy("Papers/pdf/X.Annotated.PDF")).toBe(true);
  expect(isAnnotatedCopy("Papers/pdf/x.pdf")).toBe(false);
  expect(isAnnotatedCopy("Papers/annotated.pdf")).toBe(false);
});
