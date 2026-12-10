import { expect, test } from "vitest";
import { managedBlockState, readManagedBlock, replaceManagedBlock } from "../src/library/managed";

const note = [
  "---",
  'pp-key: "1706.03762"',
  "---",
  "My intro, which the plugin must not touch.",
  "",
  "## AI Summary",
  "",
  "%% pp:begin summary %%",
  "old summary",
  "%% pp:end %%",
  "",
  "my own thoughts %% a comment %%",
  "",
  "## References",
  "",
  "%% pp:begin references %%",
  "- [[A]]",
  "- [[B]]",
  "%% pp:end %%",
  "",
  "trailing text",
  "",
].join("\n");

test("readManagedBlock returns the text between the markers, or null", () => {
  expect(readManagedBlock(note, "summary")).toBe("old summary");
  expect(readManagedBlock(note, "references")).toBe("- [[A]]\n- [[B]]");
  expect(readManagedBlock(note, "keywords")).toBeNull();
  expect(readManagedBlock("%% pp:begin summary %%\nno end", "summary")).toBeNull();
});

test("replaceManagedBlock changes only that block; everything else stays byte-identical", () => {
  const out = replaceManagedBlock(note, "summary", "new\nsummary");
  expect(out).toBe(note.replace("old summary", "new\nsummary"));
  expect(readManagedBlock(out, "references")).toBe("- [[A]]\n- [[B]]");
  const refs = replaceManagedBlock(note, "references", "- [[C]]");
  expect(refs).toBe(note.replace("- [[A]]\n- [[B]]", "- [[C]]"));
});

test("replaceManagedBlock is idempotent and round-trips through readManagedBlock", () => {
  const once = replaceManagedBlock(note, "summary", "S\n\n");
  expect(replaceManagedBlock(once, "summary", "S")).toBe(once);
  expect(readManagedBlock(once, "summary")).toBe("S");
  expect(readManagedBlock(replaceManagedBlock(note, "summary", ""), "summary")).toBe("");
});

test("a missing block is appended under its heading only when a fallback is given", () => {
  const text = "---\npp-key: x\n---\nbody";
  expect(replaceManagedBlock(text, "references", "- [[A]]")).toBe(text);
  expect(replaceManagedBlock(text, "references", "- [[A]]", { heading: "References" })).toBe(
    "---\npp-key: x\n---\nbody\n\n## References\n\n%% pp:begin references %%\n- [[A]]\n%% pp:end %%\n",
  );
  expect(replaceManagedBlock(`${text}\n`, "references", "- [[A]]", { heading: "References" })).toBe(
    "---\npp-key: x\n---\nbody\n\n## References\n\n%% pp:begin references %%\n- [[A]]\n%% pp:end %%\n",
  );
});

test("a begin marker without an end marker leaves the note unchanged", () => {
  const broken = "a\n%% pp:begin summary %%\nhalf\n\n## Later\nuser text\n";
  expect(replaceManagedBlock(broken, "summary", "new", { heading: "AI Summary" })).toBe(broken);
});

test("block names are matched exactly", () => {
  const text = "%% pp:begin summary-old %%\nx\n%% pp:end %%\n%% pp:begin summary %%\ny\n%% pp:end %%\n";
  expect(readManagedBlock(text, "summary")).toBe("y");
  expect(replaceManagedBlock(text, "summary", "z")).toBe(text.replace("\ny\n", "\nz\n"));
});

test("a block whose own end marker is gone is broken even when a later block's end follows: nothing between them is touched", () => {
  const note = [
    "## AI Summary",
    "",
    "%% pp:begin summary %%",
    "Old summary",
    "## Annotations",
    "",
    "My own notes about the paper.",
    "",
    "## References",
    "",
    "%% pp:begin references %%",
    "- [[A]]",
    "%% pp:end %%",
    "",
  ].join("\n");
  expect(readManagedBlock(note, "summary")).toBeNull();
  expect(managedBlockState(note, "summary")).toBe("broken");
  expect(replaceManagedBlock(note, "summary", "New summary", { heading: "AI Summary" })).toBe(note);
  // The intact block after it still works.
  expect(managedBlockState(note, "references")).toBe("ok");
  expect(replaceManagedBlock(note, "references", "- [[B]]")).toContain("My own notes about the paper.\n");
});

test("managedBlockState: ok, missing, or broken (begin without its end)", () => {
  expect(managedBlockState("%% pp:begin x %%\nA\n%% pp:end %%\n", "x")).toBe("ok");
  expect(managedBlockState("just text\n", "x")).toBe("missing");
  expect(managedBlockState("%% pp:begin x %%\nA\n", "x")).toBe("broken");
});
