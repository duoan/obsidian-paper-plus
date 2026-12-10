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
