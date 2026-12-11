import type { PDFDocumentProxy } from "pdfjs-dist";
import { identifyPaper } from "../citations/paperId";
import { toItems } from "../citations/types";
import { firstPageTitle, sameTitle } from "../library/titleMatch";

const cache = new WeakMap<PDFDocumentProxy, Promise<{ arxiv?: string; doi?: string } | null>>();

/** The open paper's arXiv id or DOI: from the file name, page 1's arXiv stamp, or the PDF's DOI metadata. */
export function identifyDocument(doc: PDFDocumentProxy, fileName: string): Promise<{ arxiv?: string; doi?: string } | null> {
  let result = cache.get(doc);
  if (!result) {
    result = (async () => {
      let firstPage = "";
      let doi: string | undefined;
      try {
        const page = await doc.getPage(1);
        firstPage = toItems(await page.getTextContent())
          .map((i) => i.str)
          .join(" ");
        const meta = await doc.getMetadata();
        const fromXmp: unknown = meta.metadata?.get("prism:doi");
        const fromInfo = (meta.info as Record<string, unknown> | null)?.doi;
        doi = typeof fromXmp === "string" ? fromXmp : typeof fromInfo === "string" ? fromInfo : undefined;
      } catch {
        // identify from the file name alone
      }
      return identifyPaper(fileName, firstPage, doi);
    })();
    cache.set(doc, result);
  }
  return result;
}

/** Guesses at a PDF's title, best first: its metadata's Title, then the largest text on page 1 (unrotated). */
export async function pdfTitles(doc: PDFDocumentProxy): Promise<string[]> {
  const out: string[] = [];
  try {
    const info = (await doc.getMetadata()).info as Record<string, unknown> | null;
    const title = typeof info?.Title === "string" ? info.Title.trim() : "";
    if (title.length > 3) out.push(title);
  } catch {
    // no metadata
  }
  try {
    const content = await (await doc.getPage(1)).getTextContent();
    const items = content.items.flatMap((i) => {
      if (!("str" in i)) return [];
      const [, b = 0, c = 0, d = 0, x = 0, y = 0] = i.transform as number[];
      return Math.abs(b) < 0.01 && Math.abs(c) < 0.01 ? [{ str: i.str, h: i.height || Math.abs(d), x, y, w: i.width }] : [];
    });
    const fromPage = firstPageTitle(items);
    if (fromPage && !out.some((t) => sameTitle(t, fromPage))) out.push(fromPage);
  } catch {
    // no text on page 1
  }
  return out;
}
