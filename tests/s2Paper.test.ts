import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { fetchS2Paper, matchS2Title } from "../src/citations/s2";
import type { Http } from "../src/net/http";

/** A paper in the shape the Graph API returns for these fields. */
const paper = {
  paperId: "204e3073870fae3d05bcbc2f6a8e263d9b72e776",
  externalIds: { DBLP: "conf/nips/VaswaniSPUJGKP17", ArXiv: "1706.03762", DOI: "10.48550/arXiv.1706.03762", CorpusId: 13756489 },
  url: "https://www.semanticscholar.org/paper/204e3073870fae3d05bcbc2f6a8e263d9b72e776",
  title: "Attention is All you Need",
  abstract: "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks.",
  venue: "Neural Information Processing Systems",
  year: 2017,
  authors: [
    { authorId: "40348417", name: "Ashish Vaswani" },
    { authorId: "1846258", name: "Noam M. Shazeer" },
  ],
  openAccessPdf: { url: "", status: null },
};

test("fetchS2Paper maps the paper: ids, venue, lower-cased DOI, open-access PDF only when there is a link", async () => {
  expect(await fetchS2Paper(http(200, paper), { arxiv: "1706.03762" })).toEqual({
    title: "Attention is All you Need",
    authors: ["Ashish Vaswani", "Noam M. Shazeer"],
    year: 2017,
    venue: "Neural Information Processing Systems",
    arxiv: "1706.03762",
    doi: "10.48550/arxiv.1706.03762",
    url: "https://www.semanticscholar.org/paper/204e3073870fae3d05bcbc2f6a8e263d9b72e776",
    abstract: "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks.",
    s2Id: "204e3073870fae3d05bcbc2f6a8e263d9b72e776",
  });
  const open = await fetchS2Paper(http(200, { ...paper, openAccessPdf: { url: "https://oa.example/p.pdf", status: "GREEN" } }), { arxiv: "1706.03762" });
  expect(open?.pdfUrl).toBe("https://oa.example/p.pdf");
  expect(await fetchS2Paper(http(200, { ...paper, title: "" }), { arxiv: "1706.03762" })).toBeNull();
});

function http(status: number, json: unknown): Http & { urls: string[]; headers: Array<Record<string, string> | undefined> } {
  const urls: string[] = [];
  const headers: Array<Record<string, string> | undefined> = [];
  return {
    urls,
    headers,
    getJson: (url, h) => (urls.push(url), headers.push(h), Promise.resolve({ status, json })),
    getText: () => Promise.reject(new Error("unused")),
    getBytes: () => Promise.reject(new Error("unused")),
  };
}

const FIELDS = "fields=paperId,title,authors,year,venue,externalIds,abstract,openAccessPdf,url";

test("fetchS2Paper asks by arXiv id, DOI or S2 id, sending the API key only as a header", async () => {
  const h = http(200, paper);
  await fetchS2Paper(h, { arxiv: "1706.03762" }, "k");
  await fetchS2Paper(h, { doi: "10.1145/3292500.3330701" });
  await fetchS2Paper(h, { s2: "204e3073870fae3d05bcbc2f6a8e263d9b72e776" });
  expect(h.urls).toEqual([
    `https://api.semanticscholar.org/graph/v1/paper/ARXIV:1706.03762?${FIELDS}`,
    `https://api.semanticscholar.org/graph/v1/paper/DOI:10.1145/3292500.3330701?${FIELDS}`,
    `https://api.semanticscholar.org/graph/v1/paper/204e3073870fae3d05bcbc2f6a8e263d9b72e776?${FIELDS}`,
  ]);
  expect(h.headers).toEqual([{ "x-api-key": "k" }, undefined, undefined]);
});

test("fetchS2Paper: unknown paper or failed lookup is null", async () => {
  expect(await fetchS2Paper(http(404, { error: "Paper not found" }), { arxiv: "1706.03762" })).toBeNull();
  expect(await fetchS2Paper(http(429, { message: "Too Many Requests" }), { arxiv: "1706.03762" })).toBeNull();
  const broken = http(200, null);
  broken.getJson = () => Promise.reject(new Error("offline"));
  expect(await fetchS2Paper(broken, { arxiv: "1706.03762" })).toBeNull();
});

test("matchS2Title asks the title-match endpoint and reads its first hit", async () => {
  const h = http(200, { data: [{ ...paper, matchScore: 180.2 }] });
  const m = await matchS2Title(h, "Attention is all you need!");
  expect(h.urls).toEqual([`https://api.semanticscholar.org/graph/v1/paper/search/match?query=Attention%20is%20all%20you%20need!&${FIELDS}`]);
  expect(m?.arxiv).toBe("1706.03762");
  expect(await matchS2Title(http(404, { error: "Title match not found" }), "nothing")).toBeNull();
  expect(await matchS2Title(http(200, { data: [] }), "nothing")).toBeNull();
});

test("matchS2Title: a busy or failed lookup is undefined, not \"no match\", so it can be retried", async () => {
  expect(await matchS2Title(http(429, { message: "Too Many Requests" }), "Dropout")).toBeUndefined();
  expect(await matchS2Title(http(500, null), "Dropout")).toBeUndefined();
  const offline = http(200, null);
  offline.getJson = () => Promise.reject(new Error("offline"));
  expect(await matchS2Title(offline, "Dropout")).toBeUndefined();
});

test("fetchS2Paper reads a response captured from the live API", async () => {
  const live: unknown = JSON.parse(readFileSync("tests/fixtures/s2-paper.json", "utf8"));
  const m = await fetchS2Paper(http(200, live), { arxiv: "1706.03762" });
  expect(m).toMatchObject({
    title: "Attention is All you Need",
    venue: "Neural Information Processing Systems",
    year: 2017,
    arxiv: "1706.03762",
    doi: "10.48550/arxiv.1706.03762",
    pdfUrl: "https://arxiv.org/pdf/1706.03762",
    s2Id: "204e3073870fae3d05bcbc2f6a8e263d9b72e776",
  });
  expect(m?.authors[0]).toBe("Ashish Vaswani");
  expect(m?.abstract?.startsWith("The dominant sequence transduction models")).toBe(true);
});
