import type { ImportRef } from "./importInput";
import { mergeMeta, type PaperMeta } from "./meta";

/** True when the bytes start like a PDF (a "%PDF-" header within the first 1024 bytes). */
export function isPdf(bytes: ArrayBuffer): boolean {
  const head = new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength));
  const magic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  for (let i = 0; i + magic.length <= head.length; i++) {
    if (magic.every((b, j) => head[i + j] === b)) return true;
  }
  return false;
}

/** Where to download the paper's PDF: arXiv for arXiv papers, else an open-access copy, else nowhere. */
export function pdfDownloadUrl(meta: PaperMeta): string | null {
  if (meta.arxiv) return `https://arxiv.org/pdf/${meta.arxiv}`;
  return meta.pdfUrl ?? null;
}

/** The metadata services the importer asks. */
export interface MetaSources {
  arxiv(id: string): Promise<PaperMeta | null>;
  s2(ref: ImportRef): Promise<PaperMeta | null>;
  openalex(ref: { doi: string } | { arxiv: string }): Promise<PaperMeta | null>;
}

/**
 * Everything the services know about a paper. Semantic Scholar's title wins because reference lists
 * (and so the unresolved [[Title]] links) use it; arXiv fills the abstract and authors; OpenAlex is
 * asked only for what is still missing.
 */
export async function lookupPaper(ref: ImportRef, src: MetaSources): Promise<PaperMeta | null> {
  const [s2, fromRef] = await Promise.all([src.s2(ref), "arxiv" in ref ? src.arxiv(ref.arxiv) : Promise.resolve(null)]);
  const arxivId = "arxiv" in ref ? ref.arxiv : s2?.arxiv;
  const arxiv = "arxiv" in ref ? fromRef : arxivId ? await src.arxiv(arxivId) : null;
  let meta = mergeMeta(s2, arxiv);
  const doi = ("doi" in ref ? ref.doi : undefined) ?? meta?.doi;
  if ((!meta?.abstract || !meta.venue) && (doi || arxivId)) {
    const openalex = await src.openalex(doi ? { doi } : { arxiv: arxivId as string });
    meta = mergeMeta(s2, arxiv, openalex);
  }
  if (!meta?.title) return null;
  if (arxivId) meta.arxiv = arxivId;
  if (doi) meta.doi = doi;
  meta.url = arxivId ? `https://arxiv.org/abs/${arxivId}` : doi ? `https://doi.org/${doi}` : meta.url;
  if (!meta.url) delete meta.url;
  return meta;
}
