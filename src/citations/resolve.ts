import type { Http } from "../net/http";
import { crossrefLookup } from "./crossref";
import { guessTitle, parseIdentifiers } from "./ids";
import { matchReference, titleContainment } from "./match";
import { fetchReferences, type S2Paper } from "./s2";

export interface ResolvedCitation {
  url: string;
  source: "entry" | "s2" | "crossref" | "scholar";
  title?: string;
  year?: number;
  authors?: string[];
  abstract?: string;
}

/** Best link for a paper's identifiers: arXiv abstract page, then DOI, then any URL. */
export function chooseUrl(ids: { arxiv?: string; doi?: string; url?: string }, _entry: string): string | null {
  if (ids.arxiv) return `https://arxiv.org/abs/${ids.arxiv}`;
  if (ids.doi) return `https://doi.org/${ids.doi}`;
  if (ids.url && /^https?:\/\//i.test(ids.url)) return ids.url;
  return null;
}

export function scholarUrl(entry: string): string {
  return "https://scholar.google.com/scholar?q=" + encodeURIComponent(guessTitle(entry) ?? entry.trim());
}

/**
 * Resolves reference entries of one paper to URLs: identifiers in the entry, then the paper's
 * Semantic Scholar reference list (fetched once), then Crossref, then a Google Scholar search.
 * Never rejects: every network step falls through to the next.
 */
export class CitationResolver {
  private references: Promise<S2Paper[]> | null = null;

  constructor(
    private readonly http: Http,
    private readonly paper: { arxiv?: string; doi?: string } | null,
    private readonly apiKey?: string,
  ) {}

  async resolve(entry: string): Promise<ResolvedCitation> {
    const direct = chooseUrl(parseIdentifiers(entry), entry);
    if (direct) return { url: direct, source: "entry" };

    try {
      const match = matchReference(entry, await this.loadReferences());
      const url = match && (chooseUrl(match, entry) ?? match.url);
      if (match && url) {
        const hit: ResolvedCitation = { url, source: "s2", title: match.title, authors: match.authors };
        if (match.year) hit.year = match.year;
        if (match.abstract) hit.abstract = match.abstract;
        return hit;
      }
    } catch {
      // fall through to Crossref
    }

    try {
      const hit = await crossrefLookup(this.http, entry);
      if (hit && titleContainment(hit.title, entry) >= 0.85) {
        return { url: `https://doi.org/${hit.doi}`, source: "crossref", title: hit.title };
      }
    } catch {
      // fall through to Scholar
    }

    return { url: scholarUrl(entry), source: "scholar" };
  }

  private loadReferences(): Promise<S2Paper[]> {
    if (!this.paper) return Promise.resolve([]);
    this.references ??= fetchReferences(this.http, this.paper, this.apiKey);
    return this.references;
  }
}
