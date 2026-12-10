import { S } from "../strings";
import { ExportError } from "./pdf";

/** Whether to write the copy, and what to tell the user. */
export function exportOutcome(result: { written: number; skipped: number }, path: string): { write: boolean; message: string } {
  // Nothing fits this PDF (it was likely replaced): keep whatever copy is already there.
  if (result.written === 0) return { write: false, message: S.exportNonePlaced(result.skipped) };
  return { write: true, message: S.exported(result.written, path, result.skipped) };
}

/** The Notice for an export that failed while reading the paper's data, reading the PDF, or saving the copy. */
export function exportFailureMessage(e: unknown, stage: "data" | "read" | "write", path: string): string {
  const why = e instanceof Error ? e.message : String(e);
  if (stage === "data") return S.exportDataUnreadable(why);
  if (stage === "write") return S.exportWriteFailed(path, why);
  if (e instanceof ExportError && e.reason === "password") return S.exportPassword;
  return S.exportUnreadable(why);
}
