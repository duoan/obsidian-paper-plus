import type { Http } from "../net/http";
import { windowTimers, type Timers } from "../util/timers";
import type { PaperMeta } from "./meta";

/** arXiv asks API clients to make at most one request every 3 seconds. */
export const ARXIV_SPACING_MS = 3000;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e.startsWith("#x") || e.startsWith("#X")) return String.fromCodePoint(Number.parseInt(e.slice(2), 16));
    if (e.startsWith("#")) return String.fromCodePoint(Number.parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const clean = (s: string): string => decodeXml(s).replace(/\s+/g, " ").trim();

function text(xml: string, tag: string): string | undefined {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m?.[1] === undefined ? undefined : clean(m[1]);
}

/** The first entry of an arXiv API Atom feed; null for an empty feed or an error entry. */
export function parseArxivAtom(xml: string): PaperMeta | null {
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1];
  if (!entry) return null;
  const id = /arxiv\.org\/abs\/(.+?)(?:v\d+)?$/.exec(text(entry, "id") ?? "")?.[1];
  const title = text(entry, "title");
  if (!id || !title) return null;
  const meta: PaperMeta = {
    title,
    authors: [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)].map((m) => clean(m[1] ?? "")).filter(Boolean),
    arxiv: id,
    url: `https://arxiv.org/abs/${id}`,
    pdfUrl: `https://arxiv.org/pdf/${id}`,
  };
  const year = Number(text(entry, "published")?.slice(0, 4));
  if (year) meta.year = year;
  const abstract = text(entry, "summary");
  if (abstract) meta.abstract = abstract;
  const doi = text(entry, "arxiv:doi");
  if (doi) meta.doi = doi.toLowerCase();
  const journal = text(entry, "arxiv:journal_ref");
  if (journal) meta.venue = journal;
  return meta;
}

/** arXiv API lookups, one at a time and at least 3 s apart. */
export class ArxivClient {
  private last = -Infinity;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly http: Http,
    private readonly timers: Timers = windowTimers,
    private readonly now: () => number = Date.now,
  ) {}

  fetch(id: string): Promise<PaperMeta | null> {
    const run = this.queue.then(() => this.run(id));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async run(id: string): Promise<PaperMeta | null> {
    const wait = this.last + ARXIV_SPACING_MS - this.now();
    if (wait > 0) await new Promise<void>((resolve) => this.timers.set(resolve, wait));
    this.last = this.now();
    try {
      const res = await this.http.getText(`https://export.arxiv.org/api/query?id_list=${encodeURI(id)}`);
      return res.status === 200 ? parseArxivAtom(res.text) : null;
    } catch {
      return null;
    }
  }
}
