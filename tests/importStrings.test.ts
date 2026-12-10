import { expect, test } from "vitest";
import { S } from "../src/strings";

test("a failed PDF download says why and what to do: where to put the PDF, and the link to fetch it from", () => {
  const msg = S.importPdfFailed("HTTP 403", "Papers/pdf", "doi-10.1145-123.pdf", "https://example.org/paper.pdf");
  expect(msg).toContain("HTTP 403");
  expect(msg).toContain("https://example.org/paper.pdf");
  expect(msg).toContain("Papers/pdf");
  expect(msg).toContain("doi-10.1145-123.pdf");
});
