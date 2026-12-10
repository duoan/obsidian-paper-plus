/** About 100k tokens: room for any paper in the agents' context windows. */
export const MAX_TEXT_CHARS = 400_000;

interface TextSource {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
}

/**
 * A PDF's text for agents that can't read PDFs: page by page, in pdf.js's content order (which follows the
 * columns of most papers, unlike sorting by position), keeping its line ends. Past `maxChars` it stops at a page
 * boundary and says so. A PDF without a text layer gives only the page markers.
 */
export async function extractPaperText(doc: TextSource, maxChars = MAX_TEXT_CHARS): Promise<string> {
  const parts: string[] = [];
  let length = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    if (n > 1 && length >= maxChars) {
      parts.push(`[Text cut off after page ${n - 1} of ${doc.numPages}.]`);
      break;
    }
    const { items } = await (await doc.getPage(n)).getTextContent();
    let body = "";
    for (const item of items) {
      if (!item || typeof item !== "object" || !("str" in item)) continue;
      const { str, hasEOL } = item as { str: unknown; hasEOL?: unknown };
      if (typeof str === "string") body += str + (hasEOL === true ? "\n" : "");
    }
    const chunk = `--- Page ${n} ---\n${body.trim()}`;
    parts.push(chunk);
    length += chunk.length;
  }
  return parts.join("\n\n");
}
