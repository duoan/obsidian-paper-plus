import { annotationTop, type Annotation } from "./model";

export interface SummaryContext {
  /** Link that opens the PDF at this annotation, e.g. [[paper.pdf#page=3&ann=id|p.3]]. */
  link: (a: Annotation) => string;
  /** Vault path of an area's image. */
  image: (a: Annotation) => string;
}

function lines(text: string | undefined): string[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

function entry(a: Annotation, ctx: SummaryContext): string[] {
  const link = ctx.link(a);
  const comment = lines(a.comment);
  if (a.kind === "note" || a.kind === "text") {
    const [first = "", ...rest] = comment;
    return [`- **${a.kind === "note" ? "Note" : "Text"}:** ${first} ${link}`.replace(/\s+$/, ""), ...rest.map((l) => `    - ${l}`)];
  }
  if (a.kind === "image") return [`- ![[${ctx.image(a)}]] ${link}`, ...comment.map((l) => `    - ${l}`)];
  const quote = (a.quote ?? "").replace(/\s+/g, " ").trim();
  const text = a.kind === "highlight" ? `==${quote.replace(/==/g, "＝＝")}==` : `<u>${quote.replace(/</g, "&lt;")}</u>`;
  return [`- ${text} ${link}`, ...comment.map((l) => `    - ${l}`)];
}

/** Annotations as markdown, grouped by page, top to bottom (used by the note block and "copy as markdown"). */
export function annotationsToMarkdown(annotations: Annotation[], ctx: SummaryContext): string {
  const sorted = annotations
    .filter((a) => !a.deleted)
    .sort((a, b) => a.page - b.page || annotationTop(b) - annotationTop(a) || a.created - b.created);
  const out: string[] = [];
  let page = 0;
  for (const a of sorted) {
    if (a.page !== page) {
      if (page) out.push("");
      out.push(`**Page ${a.page}**`);
      page = a.page;
    }
    out.push(...entry(a, ctx));
  }
  return out.length ? out.join("\n") + "\n" : "";
}
