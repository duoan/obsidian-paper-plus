import type { PaperMeta } from "./meta";

/** YAML double-quoted string (JSON escapes are valid YAML). */
export const yamlString = (s: string): string => JSON.stringify(s);

/** The note created for a paper the first time it is annotated (P4's import fills in the rest). */
export function minimalPaperNote(p: { key: string; title: string; pdfPath: string; date: string }): string {
  return [
    "---",
    `pp-key: ${yamlString(p.key)}`,
    `title: ${yamlString(p.title)}`,
    `pdf: ${yamlString(`[[${p.pdfPath}]]`)}`,
    "tags:",
    "  - paper",
    "status: reading",
    `added: ${p.date}`,
    "---",
    "",
    "## Annotations",
    "",
    "```paper-plus",
    "annotations",
    "```",
    "",
  ].join("\n");
}

/** The short name a paper goes by ("BERT: Pre-training of…" → "BERT"), or null. */
export function shortTitle(title: string): string | null {
  const i = title.indexOf(": ");
  if (i < 0) return null;
  const short = title.slice(0, i).trim();
  return short.length >= 3 && short.length <= 60 ? short : null;
}

/** The metadata fields of a paper note, in frontmatter order (pp-key, status, dates and tags aside). */
export function paperFrontmatter(meta: PaperMeta, opts: { pdfPath?: string }): Record<string, unknown> {
  const fm: Record<string, unknown> = { title: meta.title, authors: meta.authors };
  if (meta.year) fm.year = meta.year;
  if (meta.venue) fm.venue = meta.venue;
  if (meta.arxiv) fm.arxiv = meta.arxiv;
  if (meta.doi) fm.doi = meta.doi;
  if (meta.url) fm.url = meta.url;
  if (opts.pdfPath) fm.pdf = `[[${opts.pdfPath}]]`;
  fm.aliases = [meta.arxiv, shortTitle(meta.title)].filter((a): a is string => !!a);
  return fm;
}

export const SUMMARY_PLACEHOLDER = "Run **Generate summary** to fill this in.";

const managed = (name: string, content: string): string[] => [`%% pp:begin ${name} %%`, content, "%% pp:end %%"];

/** A full paper note: frontmatter, abstract, AI summary and references blocks, and the annotations view. */
export function paperNote(
  meta: PaperMeta,
  opts: { key: string; pdfPath?: string; date: string; references?: string; summary?: string },
): string {
  const { aliases, ...fields } = paperFrontmatter(meta, opts);
  const lines = ["---", `pp-key: ${yamlString(opts.key)}`];
  for (const [k, v] of Object.entries(fields)) lines.push(`${k}: ${JSON.stringify(v)}`);
  lines.push("status: to-read", `added: ${opts.date}`, `tags: ${JSON.stringify(["paper"])}`, `aliases: ${JSON.stringify(aliases)}`, "---", "");
  if (meta.abstract) lines.push("## Abstract", "", meta.abstract, "");
  lines.push("## AI Summary", "", ...managed("summary", opts.summary ?? SUMMARY_PLACEHOLDER), "");
  lines.push("## Annotations", "", "```paper-plus", "annotations", "```", "");
  lines.push("## References", "", ...managed("references", opts.references ?? ""), "");
  return lines.join("\n");
}
