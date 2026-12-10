import { expect, test } from "vitest";
import { fetchReferences } from "../src/citations/s2";
import { chooseUrl, CitationResolver, scholarUrl } from "../src/citations/resolve";
import type { Http } from "../src/net/http";
import s2Json from "./fixtures/s2-references.json";
import crossrefJson from "./fixtures/crossref-hit.json";

type Route = (url: string) => { status: number; json: unknown } | Error;

/** The text/bytes requests the resolver never makes. */
const jsonOnly = {
  getText: () => Promise.reject(new Error("unused")),
  getBytes: () => Promise.reject(new Error("unused")),
};

function fakeHttp(route: Route): Http & { calls: string[]; headers: Array<Record<string, string> | undefined> } {
  const calls: string[] = [];
  const headers: Array<Record<string, string> | undefined> = [];
  return {
    ...jsonOnly,
    calls,
    headers,
    getJson(url, h) {
      calls.push(url);
      headers.push(h);
      const r = route(url);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
  };
}

const S2 = "api.semanticscholar.org";
const CROSSREF = "api.crossref.org";
const emptyCrossref = { status: 200, json: { message: { items: [] } } };
const entryVaswani = "A. Vaswani, N. Shazeer, N. Parmar, et al. Attention is all you need. In NeurIPS, 2017.";
const entryHe = "[3] K. He, X. Zhang, S. Ren, and J. Sun. Deep residual learning for image recognition. In CVPR, 2016.";

test("chooseUrl prefers arXiv, then DOI, then a plain URL", () => {
  expect(chooseUrl({ arxiv: "1706.03762" }, "")).toBe("https://arxiv.org/abs/1706.03762");
  expect(chooseUrl({ doi: "10.1145/3065386" }, "")).toBe("https://doi.org/10.1145/3065386");
  expect(chooseUrl({ arxiv: "1706.03762", doi: "10.1145/3065386" }, "")).toBe("https://arxiv.org/abs/1706.03762");
  expect(chooseUrl({ url: "https://openai.com/research" }, "")).toBe("https://openai.com/research");
  expect(chooseUrl({}, "")).toBeNull();
});

test("scholarUrl searches for the guessed title, or the whole entry", () => {
  expect(scholarUrl("A. B. Some title here. 2020.")).toBe("https://scholar.google.com/scholar?q=" + encodeURIComponent("Some title here"));
  expect(scholarUrl("Smith.")).toBe("https://scholar.google.com/scholar?q=" + encodeURIComponent("Smith."));
});

test("fetchReferences maps the S2 response, sends the key, and drops empty rows", async () => {
  const http = fakeHttp(() => ({ status: 200, json: s2Json }));
  const refs = await fetchReferences(http, { arxiv: "2401.04088" }, "secret");
  expect(http.calls[0]).toContain("/paper/ARXIV:2401.04088/references?");
  expect(http.headers[0]).toEqual({ "x-api-key": "secret" });
  expect(refs).toHaveLength(6);
  expect(refs?.[0]).toMatchObject({ title: "Attention Is All You Need", year: 2017, arxiv: "1706.03762", authors: ["Ashish Vaswani", "Noam Shazeer", "Niki Parmar"] });
  expect(refs?.[1]?.doi).toBe("10.1109/CVPR.2016.90");
});

test("fetchReferences: null when the lookup failed (try again later), [] for a paper S2 doesn't know", async () => {
  expect(await fetchReferences(fakeHttp(() => ({ status: 429, json: {} })), { doi: "10.1/x" })).toBeNull();
  expect(await fetchReferences(fakeHttp(() => ({ status: 503, json: {} })), { doi: "10.1/x" })).toBeNull();
  expect(await fetchReferences(fakeHttp(() => new Error("offline")), { doi: "10.1/x" })).toBeNull();
  expect(await fetchReferences(fakeHttp(() => ({ status: 404, json: {} })), { doi: "10.1/x" })).toEqual([]);
});

test("entry with arXiv id makes no network calls", async () => {
  const http = fakeHttp(() => new Error("should not be called"));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve("Mixtral of experts. arXiv:2401.04088, 2024.");
  expect(http.calls).toHaveLength(0);
  expect(r).toEqual({ url: "https://arxiv.org/abs/2401.04088", source: "entry" });
});

test("s2 match yields arXiv url and metadata", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: s2Json } : emptyCrossref));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryVaswani);
  expect(r.source).toBe("s2");
  expect(r.url).toBe("https://arxiv.org/abs/1706.03762");
  expect(r.title).toBe("Attention Is All You Need");
  expect(r.year).toBe(2017);
  expect(r.authors).toEqual(["Ashish Vaswani", "Noam Shazeer", "Niki Parmar"]);
});

test("s2 match without ids falls back to the S2 page", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: s2Json } : emptyCrossref));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve("J. Doe. A workshop paper without identifiers anywhere. 2019.");
  expect(r).toMatchObject({ source: "s2", url: "https://www.semanticscholar.org/paper/0000000000000000000000000000000000000000" });
});

test("s2 list fetched once for many resolves", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: s2Json } : emptyCrossref));
  const resolver = new CitationResolver(http, { arxiv: "2401.04088" });
  await Promise.all([resolver.resolve(entryVaswani), resolver.resolve(entryHe), resolver.resolve("Language models are few-shot learners. 2020.")]);
  expect(http.calls.filter((u) => u.includes(S2))).toHaveLength(1);
});

test("resolves to scholar when s2 returns 429 and crossref misses", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 429, json: {} } : emptyCrossref));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryVaswani);
  expect(r).toEqual({ url: scholarUrl(entryVaswani), source: "scholar", degraded: true });
  expect(http.calls.some((u) => u.includes(CROSSREF) && !u.includes("mailto"))).toBe(true);
});

test("resolves to scholar when http throws", async () => {
  const http = fakeHttp(() => new Error("offline"));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryVaswani);
  expect(r.source).toBe("scholar");
});

test("without a known paper id, S2 is skipped", async () => {
  const http = fakeHttp((url) => (url.includes(CROSSREF) ? emptyCrossref : { status: 200, json: s2Json }));
  await new CitationResolver(http, null).resolve(entryVaswani);
  expect(http.calls.some((u) => u.includes(S2))).toBe(false);
});

test("crossref hit accepted only with title containment >= 0.85", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 429, json: {} } : { status: 200, json: crossrefJson }));
  const hit = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryHe);
  expect(hit).toMatchObject({ source: "crossref", url: "https://doi.org/10.1109/cvpr.2016.90", title: "Deep Residual Learning for Image Recognition" });
  const miss = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve("C. Cat. A study of cats and dogs in the wild. 2021.");
  expect(miss.source).toBe("scholar");
});

const realTimers = { set: (cb: () => void, ms: number) => setTimeout(cb, ms) as unknown as number, clear: (h: number | undefined) => clearTimeout(h) };

test("a failed S2 fetch is retried by a later lookup; a successful one is kept", async () => {
  let s2Calls = 0;
  const http = fakeHttp((url) => {
    if (!url.includes(S2)) return emptyCrossref;
    s2Calls++;
    return s2Calls === 1 ? { status: 429, json: {} } : { status: 200, json: s2Json };
  });
  const resolver = new CitationResolver(http, { arxiv: "2401.04088" }, undefined, { retryAfterMs: 0, timers: realTimers });
  expect(await resolver.resolve(entryHe)).toMatchObject({ source: "scholar", degraded: true });
  expect(await resolver.resolve(entryHe)).toMatchObject({ source: "s2" });
  await resolver.resolve(entryVaswani);
  expect(s2Calls).toBe(2);
});

test("right after a failure S2 is left alone (and the result is still marked degraded)", async () => {
  let s2Calls = 0;
  const http = fakeHttp((url) => (url.includes(S2) ? (s2Calls++, { status: 429, json: {} }) : emptyCrossref));
  const resolver = new CitationResolver(http, { arxiv: "2401.04088" }, undefined, { retryAfterMs: 60_000, timers: realTimers });
  await resolver.resolve(entryHe);
  expect(await resolver.resolve(entryVaswani)).toMatchObject({ source: "scholar", degraded: true });
  expect(s2Calls).toBe(1);
});

test("a genuine miss (services answered, nothing matched) is not degraded", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: { data: [] } } : emptyCrossref));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryHe);
  expect(r).toEqual({ url: scholarUrl(entryHe), source: "scholar" });
});

test("a Crossref error (not a miss) marks the result degraded", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: { data: [] } } : { status: 503, json: {} }));
  expect(await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryHe)).toMatchObject({ source: "scholar", degraded: true });
});

test("resolve gives up on services that never answer by its deadline", async () => {
  const hang: Http = { ...jsonOnly, getJson: () => new Promise(() => {}) };
  const t0 = Date.now();
  const r = await new CitationResolver(hang, { arxiv: "2401.04088" }, undefined, { deadlineMs: 50, timers: realTimers }).resolve(entryHe);
  expect(r).toMatchObject({ source: "scholar", degraded: true });
  expect(Date.now() - t0).toBeLessThan(1000);
});

test("an S2 page URL that isn't http(s) is never opened", async () => {
  const evil = { data: [{ citedPaper: { title: "A workshop paper without identifiers anywhere", url: "javascript:alert(1)", authors: [] } }] };
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: evil } : emptyCrossref));
  const r = await new CitationResolver(http, { arxiv: "2401.04088" }).resolve("J. Doe. A workshop paper without identifiers anywhere. 2019.");
  expect(r.url.startsWith("https://")).toBe(true);
});

test("a Crossref answer given because S2 failed is degraded, so S2 gets another chance later", async () => {
  const http = fakeHttp((url) => (url.includes(S2) ? { status: 429, json: {} } : { status: 200, json: crossrefJson }));
  expect(await new CitationResolver(http, { arxiv: "2401.04088" }).resolve(entryHe)).toMatchObject({ source: "crossref", degraded: true });
  const ok = fakeHttp((url) => (url.includes(S2) ? { status: 200, json: { data: [] } } : { status: 200, json: crossrefJson }));
  expect((await new CitationResolver(ok, { arxiv: "2401.04088" }).resolve(entryHe)).degraded).toBeUndefined();
});
