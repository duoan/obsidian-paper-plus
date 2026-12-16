import { expect, test } from "vitest";
import { readManagedBlock } from "../src/library/managed";
import type { PaperMeta } from "../src/library/meta";
import { fillFrontmatter, paperFrontmatter, paperNote, shortTitle, upgradeNoteBody } from "../src/library/noteTemplate";

/** Frontmatter lines are `key: <JSON>` (JSON is YAML) or a plain date/word scalar. */
function frontmatter(text: string): Array<[string, unknown]> {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m?.[1]) throw new Error("no frontmatter");
  return m[1].split("\n").map((line) => {
    const kv = /^([\w-]+): (.*)$/.exec(line);
    if (!kv?.[1] || kv[2] === undefined) throw new Error(`bad line: ${line}`);
    const raw = kv[2];
    return [kv[1], /^[\w-]+$/.test(raw) && Number.isNaN(Number(raw)) ? raw : (JSON.parse(raw) as unknown)];
  });
}

const attention: PaperMeta = {
  title: "Attention Is All You Need",
  authors: ["Ashish Vaswani", "Noam Shazeer"],
  year: 2017,
  venue: "NeurIPS",
  arxiv: "1706.03762",
  url: "https://arxiv.org/abs/1706.03762",
  abstract: "The dominant sequence transduction models…",
};

test("paperNote frontmatter: keys in order, quoted pdf wikilink, aliases, to-read", () => {
  const text = paperNote(attention, { key: "1706.03762", pdfPath: "Papers/pdf/1706.03762.pdf", date: "2026-12-10" });
  expect(frontmatter(text)).toEqual([
    ["pp-key", "1706.03762"],
    ["title", "Attention Is All You Need"],
    ["authors", ["Ashish Vaswani", "Noam Shazeer"]],
    ["year", 2017],
    ["venue", "NeurIPS"],
    ["arxiv", "1706.03762"],
    ["url", "https://arxiv.org/abs/1706.03762"],
    ["pdf", "[[Papers/pdf/1706.03762.pdf]]"],
    ["status", "to-read"],
    ["added", "2026-12-10"],
    ["tags", ["paper"]],
    ["aliases", ["1706.03762"]],
  ]);
});

test("paperNote body: abstract, annotations block, references block, and no AI summary", () => {
  const text = paperNote(attention, { key: "1706.03762", date: "2026-12-10", references: "- [[A]]" });
  const body = text.slice(text.indexOf("\n---\n", 4) + 5);
  const order = ["## Abstract", "The dominant sequence", "## Annotations", "```paper-plus\nannotations\n```", "## References"];
  const at = order.map((s) => body.indexOf(s));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
  expect(text).not.toContain("AI Summary");
  expect(text).not.toContain("pp:begin summary");
  expect(readManagedBlock(text, "references")).toBe("- [[A]]");
  expect(text).not.toContain("pdf:"); // no PDF yet
});

test("paperNote: no abstract, quotes and colons are escaped", () => {
  const meta: PaperMeta = { title: 'BERT: Pre-training of "Deep" Bidirectional Transformers', authors: [], doi: "10.18653/v1/n19-1423" };
  const text = paperNote(meta, { key: "10.18653-v1-n19-1423", date: "2026-12-10" });
  const fm = Object.fromEntries(frontmatter(text));
  expect(fm.title).toBe(meta.title);
  expect(fm.doi).toBe("10.18653/v1/n19-1423");
  expect(fm.aliases).toEqual(["BERT"]);
  expect(fm.authors).toEqual([]);
  expect(text).not.toContain("## Abstract");
});

test("paperFrontmatter: the metadata fields to fill into an existing note", () => {
  expect(paperFrontmatter(attention, { pdfPath: "Papers/pdf/1706.03762.pdf" })).toEqual({
    title: "Attention Is All You Need",
    authors: ["Ashish Vaswani", "Noam Shazeer"],
    year: 2017,
    venue: "NeurIPS",
    arxiv: "1706.03762",
    url: "https://arxiv.org/abs/1706.03762",
    pdf: "[[Papers/pdf/1706.03762.pdf]]",
    aliases: ["1706.03762"],
  });
  expect(paperFrontmatter({ title: "T", authors: [] }, {})).toEqual({ title: "T", authors: [], aliases: [] });
});

test("shortTitle: the part before the first colon, when it is 3–60 characters", () => {
  expect(shortTitle("BERT: Pre-training of Deep Bidirectional Transformers")).toBe("BERT");
  expect(shortTitle("Attention Is All You Need")).toBeNull();
  expect(shortTitle("A: tiny")).toBeNull();
  expect(shortTitle(`${"x".repeat(61)}: long`)).toBeNull();
  expect(shortTitle("Mixtral of Experts")).toBeNull();
});

const minimal = [
  "---",
  'pp-key: "1706.03762"',
  'title: "1706.03762"',
  "---",
  "",
  "my own line",
  "",
  "## Annotations",
  "",
  "```paper-plus",
  "annotations",
  "```",
  "",
].join("\n");

test("upgradeNoteBody adds Abstract before Annotations and a References block at the end, and no AI summary", () => {
  const out = upgradeNoteBody(minimal, attention, { references: "- [[A]]" });
  expect(out).not.toContain("AI Summary");
  const order = ["my own line", "## Abstract", "The dominant sequence", "## Annotations", "## References", "- [[A]]"];
  const at = order.map((s) => out.indexOf(s));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
  expect(out.startsWith(minimal.slice(0, minimal.indexOf("## Annotations")))).toBe(true);
});

test("upgradeNoteBody on a full note rewrites only the references block", () => {
  const full = paperNote(attention, { key: "1706.03762", date: "2026-12-10", references: "- old" });
  const edited = full.replace("## Annotations", "user paragraph\n\n## Annotations");
  const out = upgradeNoteBody(edited, { ...attention, abstract: "changed" }, { references: "- new" });
  expect(out).toBe(edited.replace("- old", "- new"));
  expect(upgradeNoteBody(edited, attention, {})).toBe(edited); // no references given: nothing to change
});

test("upgradeNoteBody without Annotations heading appends the abstract; without an abstract changes nothing", () => {
  const note = "---\npp-key: k\n---\nhello\n";
  expect(upgradeNoteBody(note, { title: "T", authors: [], abstract: "A." }, {})).toBe(`${note}\n## Abstract\n\nA.\n`);
  expect(upgradeNoteBody(note, { title: "T", authors: [] }, {})).toBe(note);
});

test("upgradeNoteBody leaves an AI Summary section an earlier version wrote as it is", () => {
  const old = paperNote(attention, { key: "1706.03762", date: "2026-12-10", references: "- old" }).replace(
    "## Annotations",
    "## AI Summary\n\n%% pp:begin summary %%\nmy summary\n%% pp:end %%\n\n## Annotations",
  );
  expect(upgradeNoteBody(old, attention, { references: "- new" })).toBe(old.replace("- old", "- new"));
});

test("fillFrontmatter fills only missing fields, keeps status/tags, adds aliases, replaces an auto title", () => {
  const fm: Record<string, unknown> = { "pp-key": "1706.03762", title: "1706.03762", status: "reading", tags: ["paper", "nlp"], aliases: ["Transformer"], venue: "my venue" };
  fillFrontmatter(fm, paperFrontmatter(attention, { pdfPath: "Papers/pdf/1706.03762.pdf" }), ["1706.03762"]);
  expect(fm).toEqual({
    "pp-key": "1706.03762",
    title: "Attention Is All You Need",
    status: "reading",
    tags: ["paper", "nlp"],
    aliases: ["Transformer", "1706.03762"],
    venue: "my venue",
    authors: ["Ashish Vaswani", "Noam Shazeer"],
    year: 2017,
    arxiv: "1706.03762",
    url: "https://arxiv.org/abs/1706.03762",
    pdf: "[[Papers/pdf/1706.03762.pdf]]",
  });
  const userTitled: Record<string, unknown> = { title: "My reading of the Transformer paper", authors: [] };
  fillFrontmatter(userTitled, paperFrontmatter(attention, {}), ["1706.03762"]);
  expect(userTitled.title).toBe("My reading of the Transformer paper");
  expect(userTitled.authors).toEqual(["Ashish Vaswani", "Noam Shazeer"]); // an empty list counts as missing
});

test("fillFrontmatter adds no empty aliases list", () => {
  const fm: Record<string, unknown> = { title: "T" };
  fillFrontmatter(fm, paperFrontmatter({ title: "T", authors: ["A"] }, {}), []);
  expect(fm).toEqual({ title: "T", authors: ["A"] });
});

test("paperNote leaves out aliases when there are none", () => {
  const text = paperNote({ title: "Long Short-Term Memory", authors: ["S. Hochreiter"], doi: "10.1162/neco.1997.9.8.1735" }, { key: "k", date: "2026-12-10" });
  expect(frontmatter(text).map(([k]) => k)).not.toContain("aliases");
});
