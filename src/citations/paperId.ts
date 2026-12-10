import { parseIdentifiers } from "./ids";

/** Identify the open paper: arXiv-style file name, then an arXiv stamp on page 1, then the PDF's DOI. */
export function identifyPaper(fileName: string, firstPageText: string, metadataDoi?: string): { arxiv?: string; doi?: string } | null {
  const base = fileName.split("/").pop() ?? fileName;
  const fromName = /^(\d{4}\.\d{4,5})(?:v\d+)?\.pdf$/i.exec(base)?.[1];
  if (fromName) return { arxiv: fromName };
  const ids = parseIdentifiers(firstPageText);
  if (ids.arxiv) return { arxiv: ids.arxiv };
  const doi = metadataDoi?.trim() || ids.doi;
  return doi ? { doi } : null;
}
