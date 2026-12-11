import type { CitationClick } from "../settings";

export type Dest = string | unknown[];

/** What a click on an internal link does: citations follow the setting (a modifier flips it); other links jump. */
export function decideCitationClick(isCitation: boolean, mods: { meta: boolean; ctrl: boolean }, setting: CitationClick): "browser" | "jump" {
  if (!isCitation) return "jump";
  if (!(mods.meta || mods.ctrl)) return setting;
  return setting === "browser" ? "jump" : "browser";
}

/** Undo pdf.js's `escape()`d hash (Latin-1 %XX and %uXXXX), falling back from UTF-8 decoding. */
function decodeHash(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s.replace(/%u([0-9a-f]{4})|%([0-9a-f]{2})/gi, (_, u: string | undefined, b: string | undefined) =>
      String.fromCharCode(parseInt(u ?? b ?? "0", 16)),
    );
  }
}

/** The destination encoded in an internal link's href (`#name` or `#[json array]`); null for anything else. */
export function destFromHref(href: string | null | undefined): Dest | null {
  if (!href?.startsWith("#") || href.length < 2) return null;
  const raw = decodeHash(href.slice(1));
  if (raw.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as unknown[];
    } catch {
      // not JSON: a destination name that starts with "["
    }
  }
  return raw;
}

/**
 * pdf.js gives every link inside the PDF a title copied from the text under it ("21" for a [21] citation), so the
 * browser shows that text as a tooltip about a second into a hover. The text is already
 * in the text layer beneath the link, so the title only duplicates it; links that leave the PDF keep their URL title.
 * Returns how many titles were removed.
 */
export function dropInternalLinkTitles(
  anchors: Iterable<{ getAttribute(name: string): string | null; removeAttribute(name: string): void }>,
): number {
  let dropped = 0;
  for (const a of anchors) {
    if (a.getAttribute("title") === null || !a.getAttribute("href")?.startsWith("#")) continue;
    a.removeAttribute("title");
    dropped++;
  }
  return dropped;
}

/**
 * Many LaTeX papers keep hyperref's default of drawing a coloured box around every link (red for sections and
 * figures, green for citations, cyan for URLs), and pdf.js draws those borders over the page. Paper+ shows links
 * the way browsers' PDF viewers do, without them; the pointer cursor still marks a link. pdf.js sets the border as
 * inline styles; clearing its style (solid, dashed, or underline's bottom edge) leaves none, so nothing is drawn.
 * Cleared through setCssStyles: the community directory's scan rejects writing element.style directly, even "".
 */
export function hideLinkBorders(sections: Iterable<Pick<HTMLElement, "setCssStyles">>): void {
  for (const s of sections) s.setCssStyles({ borderStyle: "", borderBottomStyle: "" });
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The point an explicit destination targets, in PDF user space (null = not specified). */
export function destPoint(dest: unknown[]): { left: number | null; top: number | null } {
  const type = (dest[1] as { name?: unknown } | undefined)?.name;
  switch (type) {
    case "XYZ":
      return { left: num(dest[2]), top: num(dest[3]) };
    case "FitH":
    case "FitBH":
      return { left: null, top: num(dest[2]) };
    case "FitV":
    case "FitBV":
      return { left: num(dest[2]), top: null };
    case "FitR":
      return { left: num(dest[2]), top: num(dest[5]) };
    default:
      return { left: null, top: null };
  }
}
