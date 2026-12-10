import { expect, test } from "vitest";
import { readManagedBlock } from "../src/library/managed";
import type { PaperMeta } from "../src/library/meta";
import { paperFrontmatter, paperNote, shortTitle } from "../src/library/noteTemplate";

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

test("paperNote body: abstract, summary block with placeholder, annotations block, references block", () => {
  const text = paperNote(attention, { key: "1706.03762", date: "2026-12-10", references: "- [[A]]" });
  const body = text.slice(text.indexOf("\n---\n", 4) + 5);
  const order = ["## Abstract", "The dominant sequence", "## AI Summary", "## Annotations", "```paper-plus\nannotations\n```", "## References"];
  const at = order.map((s) => body.indexOf(s));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
  expect(readManagedBlock(text, "summary")).toBe("Run **Generate summary** to fill this in.");
  expect(readManagedBlock(text, "references")).toBe("- [[A]]");
  expect(text).not.toContain("pdf:"); // no PDF yet
});

test("paperNote: summary given, no abstract, quotes and colons are escaped", () => {
  const meta: PaperMeta = { title: 'BERT: Pre-training of "Deep" Bidirectional Transformers', authors: [], doi: "10.18653/v1/n19-1423" };
  const text = paperNote(meta, { key: "10.18653-v1-n19-1423", date: "2026-12-10", summary: "S" });
  const fm = Object.fromEntries(frontmatter(text));
  expect(fm.title).toBe(meta.title);
  expect(fm.doi).toBe("10.18653/v1/n19-1423");
  expect(fm.aliases).toEqual(["BERT"]);
  expect(fm.authors).toEqual([]);
  expect(readManagedBlock(text, "summary")).toBe("S");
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
