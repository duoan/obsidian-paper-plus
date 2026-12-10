import { managedBlockState, readManagedBlock, replaceManagedBlock } from "./managed";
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
  lines.push("status: to-read", `added: ${opts.date}`, `tags: ${JSON.stringify(["paper"])}`);
  if (Array.isArray(aliases) && aliases.length) lines.push(`aliases: ${JSON.stringify(aliases)}`);
  lines.push("---", "");
  if (meta.abstract) lines.push("## Abstract", "", meta.abstract, "");
  lines.push("## AI Summary", "", ...managed("summary", opts.summary ?? SUMMARY_PLACEHOLDER), "");
  lines.push("## Annotations", "", "```paper-plus", "annotations", "```", "");
  lines.push("## References", "", ...managed("references", opts.references ?? ""), "");
  return lines.join("\n");
}

const ANNOTATIONS_HEADING = /^## Annotations[ \t]*$/m;

/**
 * Bring a paper note's body up to the full template: add the Abstract and AI Summary sections when
 * missing (before Annotations), and rewrite the references block when references are given. Text the
 * user wrote, and blocks that already exist, are left as they are.
 */
export function upgradeNoteBody(text: string, meta: PaperMeta, opts: { references?: string }): string {
  const sections: string[] = [];
  if (meta.abstract && !/^## Abstract[ \t]*$/m.test(text)) sections.push(`## Abstract\n\n${meta.abstract}\n`);
  if (!text.includes("%% pp:begin summary %%") && !/^## AI Summary[ \t]*$/m.test(text)) {
    sections.push(`## AI Summary\n\n${managed("summary", SUMMARY_PLACEHOLDER).join("\n")}\n`);
  }
  let out = text;
  if (sections.length) {
    const at = ANNOTATIONS_HEADING.exec(out)?.index;
    if (at !== undefined) out = `${out.slice(0, at)}${sections.join("\n")}\n${out.slice(at)}`;
    else out = `${out}${out.endsWith("\n") ? "" : "\n"}\n${sections.join("\n")}`;
  }
  if (opts.references !== undefined) out = replaceManagedBlock(out, "references", opts.references, { heading: "References" });
  return out;
}

const isEmpty = (v: unknown): boolean => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * Fill a note's frontmatter from `fields` without overriding the user: only missing values are set,
 * aliases are added to, and the title is replaced only when it is one the plugin made up (`autoTitles`).
 */
export function fillFrontmatter(fm: Record<string, unknown>, fields: Record<string, unknown>, autoTitles: string[]): void {
  for (const [key, value] of Object.entries(fields)) {
    if (key === "aliases") {
      const current = Array.isArray(fm.aliases) ? (fm.aliases as unknown[]) : isEmpty(fm.aliases) ? [] : [fm.aliases];
      const added = (value as string[]).filter((a) => !current.includes(a));
      if (added.length) fm.aliases = [...current, ...added];
    } else if (isEmpty(fm[key]) || (key === "title" && typeof fm.title === "string" && autoTitles.includes(fm.title))) {
      fm[key] = value;
    }
  }
}

/** Whether the note still waits for its first summary: no summary block, or one holding only the placeholder. */
export function summaryPending(text: string): boolean {
  const state = managedBlockState(text, "summary");
  if (state === "missing") return true;
  return state === "ok" && readManagedBlock(text, "summary")?.trim() === SUMMARY_PLACEHOLDER;
}
