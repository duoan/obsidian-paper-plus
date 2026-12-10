import type { Http } from "../net/http";
import type { PaperMeta } from "./meta";

interface OpenAlexWork {
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  doi?: string | null;
  ids?: { arxiv?: string | null } | null;
  authorships?: Array<{ author?: { display_name?: string | null } | null }> | null;
  abstract_inverted_index?: Record<string, number[]> | null;
  primary_location?: { source?: { display_name?: string | null } | null; pdf_url?: string | null } | null;
  best_oa_location?: { pdf_url?: string | null } | null;
}

/** OpenAlex stores abstracts as word → positions; put the words back in order. */
function abstractFrom(index: Record<string, number[]>): string {
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) for (const p of positions) words[p] = word;
  return words.filter((w) => w !== undefined).join(" ");
}

function toMeta(w: OpenAlexWork): PaperMeta | null {
  const title = (w.title ?? w.display_name)?.trim();
  if (!title) return null;
  const meta: PaperMeta = { title, authors: (w.authorships ?? []).flatMap((a) => (a.author?.display_name ? [a.author.display_name] : [])) };
  if (w.publication_year) meta.year = w.publication_year;
  const venue = w.primary_location?.source?.display_name;
  if (venue) meta.venue = venue;
  const doi = w.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase();
  if (doi) {
    meta.doi = doi;
    meta.url = `https://doi.org/${doi}`;
  }
  const arxiv = /arxiv\.org\/abs\/(.+?)(?:v\d+)?$/.exec(w.ids?.arxiv ?? "")?.[1] ?? /^10\.48550\/arxiv\.(.+)$/.exec(doi ?? "")?.[1];
  if (arxiv) meta.arxiv = arxiv;
  if (w.abstract_inverted_index) {
    const abstract = abstractFrom(w.abstract_inverted_index);
    if (abstract) meta.abstract = abstract;
  }
  const pdf = w.best_oa_location?.pdf_url ?? w.primary_location?.pdf_url;
  if (pdf) meta.pdfUrl = pdf;
  return meta;
}

/** A work from OpenAlex by DOI (arXiv papers by arXiv's own DOI). No contact details are sent. */
export async function fetchOpenAlex(http: Http, ref: { doi: string } | { arxiv: string }): Promise<PaperMeta | null> {
  const doi = "doi" in ref ? ref.doi : `10.48550/arxiv.${ref.arxiv}`;
  try {
    const res = await http.getJson(`https://api.openalex.org/works/doi:${encodeURI(doi)}`);
    return res.status === 200 && res.json ? toMeta(res.json) : null;
  } catch {
    return null;
  }
}
