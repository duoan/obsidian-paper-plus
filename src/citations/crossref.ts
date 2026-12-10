import type { Http } from "../net/http";

/** Crossref's best bibliographic match for an entry (no mailto: nothing identifying is sent); throws if Crossref fails. */
export async function crossrefLookup(http: Http, entry: string): Promise<{ doi: string; title: string } | null> {
  const url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(entry.slice(0, 500))}&rows=1&select=DOI,title,score`;
  const res = await http.getJson(url);
  if (res.status !== 200) throw new Error(`Crossref answered ${res.status}`);
  const item = (res.json as { message?: { items?: Array<{ DOI?: string; title?: string[] }> } } | null)?.message?.items?.[0];
  const title = item?.title?.[0];
  return item?.DOI && title ? { doi: item.DOI, title } : null;
}
