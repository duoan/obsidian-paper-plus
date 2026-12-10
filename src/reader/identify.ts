import type { PDFDocumentProxy } from "pdfjs-dist";
import { identifyPaper } from "../citations/paperId";
import { toItems } from "../citations/types";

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
