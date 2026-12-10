import type { Http } from "../net/http";
import { crossrefLookup } from "./crossref";
import { guessTitle, parseIdentifiers } from "./ids";
import { matchReference, titleContainment } from "./match";
import { fetchReferences, type S2Paper } from "./s2";
import { windowTimers, type Timers } from "../util/timers";

export interface ResolvedCitation {
  url: string;
  source: "entry" | "s2" | "crossref" | "scholar";
  title?: string;
  year?: number;
  authors?: string[];
  abstract?: string;
  /** A lookup failed or was skipped, so a better answer may exist: don't cache this one. */
  degraded?: boolean;
}

export interface ResolverOptions {
  /** After a failed S2 fetch, skip S2 for this long (default 30 s). */
  retryAfterMs?: number;
  /** All network lookups for one entry end by this (default 10 s). */
  deadlineMs?: number;
  timers?: Timers;
  now?: () => number;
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
  private references: S2Paper[] | null = null;
  private loading: Promise<S2Paper[] | null> | null = null;
  private failedAt = -Infinity;
  private readonly retryAfterMs: number;
  private readonly deadlineMs: number;
  private readonly timers: Timers;
  private readonly now: () => number;

  constructor(
    private readonly http: Http,
    private readonly paper: { arxiv?: string; doi?: string } | null,
    private readonly apiKey?: string,
    options: ResolverOptions = {},
  ) {
    this.retryAfterMs = options.retryAfterMs ?? 30_000;
    this.deadlineMs = options.deadlineMs ?? 10_000;
    this.timers = options.timers ?? windowTimers;
    this.now = options.now ?? Date.now;
  }

  async resolve(entry: string): Promise<ResolvedCitation> {
    const direct = chooseUrl(parseIdentifiers(entry), entry);
    if (direct) return { url: direct, source: "entry" };
    const deadline = this.now() + this.deadlineMs;
    let degraded = false;

    try {
      const references = await this.within(deadline, this.loadReferences());
      if (references === null) degraded = true;
      const match = references && matchReference(entry, references);
      const url = match && chooseUrl(match, entry);
      if (match && url) {
        const hit: ResolvedCitation = { url, source: "s2", title: match.title, authors: match.authors };
        if (match.year) hit.year = match.year;
        if (match.abstract) hit.abstract = match.abstract;
        return hit;
      }
    } catch {
      degraded = true; // timed out; fall through to Crossref
    }

    try {
      const hit = await this.within(deadline, crossrefLookup(this.http, entry));
      if (hit && titleContainment(hit.title, entry) >= 0.85) {
        const crossref: ResolvedCitation = { url: `https://doi.org/${hit.doi}`, source: "crossref", title: hit.title };
        return degraded ? { ...crossref, degraded } : crossref;
      }
    } catch {
      degraded = true; // Crossref failed or timed out; fall through to Scholar
    }

    const scholar: ResolvedCitation = { url: scholarUrl(entry), source: "scholar" };
    return degraded ? { ...scholar, degraded } : scholar;
  }

  /** The S2 reference list: kept once fetched; null (skipped) for a while after a failure. */
  private loadReferences(): Promise<S2Paper[] | null> {
    if (!this.paper) return Promise.resolve([]);
    if (this.references) return Promise.resolve(this.references);
    if (this.now() - this.failedAt < this.retryAfterMs) return Promise.resolve(null);
    this.loading ??= fetchReferences(this.http, this.paper, this.apiKey)
      .then((references) => {
        if (references) this.references = references;
        else this.failedAt = this.now();
        return references;
      })
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }

  /** `promise`, or a rejection once the deadline passes. */
  private within<T>(deadline: number, promise: Promise<T>): Promise<T> {
    const ms = deadline - this.now();
    if (ms <= 0) return Promise.reject(new Error("Citation lookup deadline passed"));
    let handle: number | undefined;
    const timeout = new Promise<never>((_, reject) => {
      handle = this.timers.set(() => reject(new Error("Citation lookup deadline passed")), ms);
    });
    return Promise.race([promise, timeout]).finally(() => this.timers.clear(handle));
  }
}
