import { expect, test } from "vitest";
import { exportFailureMessage, exportOutcome } from "../src/export/outcome";
import { ExportError } from "../src/export/pdf";
import { S } from "../src/strings";

test("exportOutcome: when nothing lands on a page of this PDF, no copy is written and an earlier copy is kept", () => {
  const o = exportOutcome({ written: 0, skipped: 3 }, "Papers/pdf/x.annotated.pdf");
  expect(o.write).toBe(false);
  expect(o.message).toBe(S.exportNonePlaced(3));
});

test("exportOutcome: placed annotations are written, with the count, the path and what was left out", () => {
  expect(exportOutcome({ written: 2, skipped: 1 }, "p.annotated.pdf")).toEqual({ write: true, message: S.exported(2, "p.annotated.pdf", 1) });
});

test("exportFailureMessage: a failed save names the copy instead of blaming the PDF; reading failures say what they are", () => {
  expect(exportFailureMessage(new Error("Destination file already exists!"), "write", "p.annotated.pdf")).toBe(S.exportWriteFailed("p.annotated.pdf", "Destination file already exists!"));
  expect(exportFailureMessage(new ExportError("password", "needs a password"), "read", "p.annotated.pdf")).toBe(S.exportPassword);
  expect(exportFailureMessage(new Error("Invalid PDF structure"), "read", "p.annotated.pdf")).toBe(S.exportUnreadable("Invalid PDF structure"));
  expect(exportFailureMessage(new Error("ENOENT"), "data", "p.annotated.pdf")).toBe(S.exportDataUnreadable("ENOENT"));
});
