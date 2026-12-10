import { expect, test, vi } from "vitest";

vi.mock("obsidian", () => ({ WorkspaceLeaf: class {}, FileView: class {}, Platform: {} }));
const { shouldRedirect } = await import("../src/reader/redirect");

test("redirects PDFs only when enabled and not bypassed", () => {
  expect(shouldRedirect({ type: "pdf" }, true, false)).toBe(true);
  expect(shouldRedirect({ type: "pdf" }, false, false)).toBe(false);
  expect(shouldRedirect({ type: "pdf" }, true, true)).toBe(false);
  expect(shouldRedirect({ type: "markdown" }, true, false)).toBe(false);
});
