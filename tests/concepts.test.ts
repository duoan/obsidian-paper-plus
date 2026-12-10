import { expect, test } from "vitest";
import { conceptNames, conceptNote } from "../src/library/concepts";

test("conceptNames: keyword links and plain strings from paper notes, deduped ignoring case, sorted", () => {
  const names = conceptNames([
    { "pp-key": "1706.03762", keywords: ["[[Transformer]]", "[[Self-Attention|attention]]", "Machine Translation"] },
    { "pp-key": "2401.04088", keywords: ["[[Mixture of Experts]]", "[[transformer]]", 42, ""] },
    { title: "My own note", keywords: ["[[Not a paper concept]]"] }, // no pp-key: ignored
    { "pp-key": "x", keywords: "[[Single]]" },
    null,
  ]);
  expect(names).toEqual(["Machine Translation", "Mixture of Experts", "Self-Attention", "Single", "Transformer"]);
});

test("conceptNote: tagged concept, one line saying papers link here", () => {
  expect(conceptNote()).toBe('---\ntags: ["concept"]\n---\n\nPapers that mention this concept link here.\n');
});
