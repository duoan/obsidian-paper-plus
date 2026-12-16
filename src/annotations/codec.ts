import { ANNOTATION_KINDS, annotationTop, type Annotation, type AnnotationKind, type PdfRect } from "./model";

export interface AnnotationFileContext {
  pdfPath: string;
  paperKey: string;
  deviceId: string;
  /** Display name for a color, e.g. "yellow" or the user's label. */
  colorName: (hex: string) => string;
  /** Vault path of an area's image. */
  imagePath: (a: Annotation) => string;
}

const META = /%%pp (\{[^%\n]*\})%%/g;
const ZWSP = "​";

/** JSON with every "%" escaped, so it can sit inside an Obsidian %% comment. */
function metaJson(a: Annotation): string {
  return JSON.stringify(a).replace(/%/g, "\\u0025");
}

/** Visible text: break up "%%" so it can't open an Obsidian comment or fake a record. */
function visible(s: string): string {
  return s.replace(/%%/g, `%${ZWSP}%`);
}

function quoteLines(s: string): string[] {
  return visible(s)
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"));
}

function compare(a: Annotation, b: Annotation): number {
  if (!!a.deleted !== !!b.deleted) return a.deleted ? 1 : -1;
  if (a.deleted) return a.id.localeCompare(b.id);
  return a.page - b.page || annotationTop(b) - annotationTop(a) || a.created - b.created || a.id.localeCompare(b.id);
}

/** The whole log file for one device: frontmatter, then one callout per live annotation, then tombstones. */
export function encodeAnnotations(records: Annotation[], ctx: AnnotationFileContext): string {
  const out = [
    "---",
    "pp-data: annotations",
    `pp-key: ${JSON.stringify(ctx.paperKey)}`,
    `device: ${ctx.deviceId}`,
    "---",
    "",
    "This file is written by Paper+ on one device. Edit annotations in the PDF.",
    "",
  ];
  for (const a of [...records].sort(compare)) {
    if (a.deleted) {
      out.push(`%%pp ${metaJson(a)}%%`, "");
      continue;
    }
    const lines = [`> [!pp-${a.kind}|${ctx.colorName(a.color)}] [[${ctx.pdfPath}#page=${a.page}&ann=${a.id}|p.${a.page}]]`];
    if (a.quote) lines.push(...quoteLines(a.quote));
    if (a.kind === "image") lines.push(`> ![[${ctx.imagePath(a)}]]`);
    // A text box's text is what it is, so it goes right under the link; a comment is set off by a blank line.
    if (a.comment) lines.push(...(a.kind === "text" ? [] : [">"]), ...quoteLines(a.comment));
    lines.push(`> %%pp ${metaJson(a)}%%`);
    out.push(...lines, "");
  }
  return out.join("\n");
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isRect = (r: unknown): r is PdfRect => Array.isArray(r) && r.length === 4 && r.every(isNum);

function validate(raw: unknown): Annotation | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id || !isNum(r.ts)) return null;
  if (r.deleted === true) return { id: r.id, ts: r.ts, deleted: true } as Annotation;
  if (!ANNOTATION_KINDS.includes(r.kind as AnnotationKind)) return null;
  if (!isNum(r.page) || r.page < 1 || !Array.isArray(r.rects) || !r.rects.every(isRect)) return null;
  if (typeof r.color !== "string" || !isNum(r.created) || typeof r.author !== "string") return null;
  const a: Annotation = {
    id: r.id,
    ts: r.ts,
    kind: r.kind as AnnotationKind,
    page: Math.floor(r.page),
    rects: r.rects,
    color: r.color,
    created: r.created,
    author: r.author,
  };
  if (typeof r.quote === "string") a.quote = r.quote;
  if (typeof r.comment === "string") a.comment = r.comment;
  if (isNum(r.fontSize) && r.fontSize > 0) a.fontSize = r.fontSize;
  return a;
}

/** Every valid record in a log file; anything unparseable is skipped. */
export function decodeAnnotations(text: string): Annotation[] {
  const out: Annotation[] = [];
  for (const match of text.matchAll(META)) {
    try {
      const a = validate(JSON.parse(match[1] ?? ""));
      if (a) out.push(a);
    } catch {
      // not JSON: skip
    }
  }
  return out;
}
