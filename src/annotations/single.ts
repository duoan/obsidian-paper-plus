import type { Annotation } from "./model";

/**
 * One annotation as markdown, for dragging into a note or copying: a highlight or underline as a quote callout with
 * the link back to it, a note or text box as its text and the link, an area as its image and the link. A comment
 * follows after a blank line.
 */
export function annotationToMarkdown(a: Annotation, ctx: { link: string; image?: string }): string {
  const comment = a.comment?.trim() ?? "";
  if (a.kind === "note" || a.kind === "text") return comment ? `${comment} ${ctx.link}` : ctx.link;
  const head =
    a.kind === "image"
      ? `![[${ctx.image ?? ""}]]\n${ctx.link}`
      : [`> [!quote] ${ctx.link}`, ...(a.quote ?? "").split("\n").map((line) => (line ? `> ${line}` : ">"))].join("\n");
  return comment ? `${head}\n\n${comment}` : head;
}
