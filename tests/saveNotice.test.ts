import { expect, test } from "vitest";
import { noticeError, paperName } from "../src/store/saveNotice";

test("a save notice names the paper by its PDF, not its key", () => {
  expect(paperName("1706.03762", "Papers/pdf/Attention is All you Need.pdf")).toBe("Attention is All you Need");
  expect(paperName("1706.03762", "")).toBe("1706.03762"); // no view has said which PDF
});

test("a save notice gives the error without the vault's long folder path", () => {
  const e = new Error("ENOTDIR: not a directory, open '/Users/me/Library/Mobile Documents/iCloud~md~obsidian/Documents/Personal/Papers/_data/k/ink.mac-ce02.md'");
  expect(noticeError(e)).toBe("ENOTDIR: not a directory, open 'ink.mac-ce02.md'");
  expect(noticeError(new Error("disk full"))).toBe("disk full");
  expect(noticeError("offline")).toBe("offline");
});
