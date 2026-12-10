import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { fetchOpenAlex } from "../src/library/openalex";
import type { Http } from "../src/net/http";

const work: unknown = JSON.parse(readFileSync("tests/fixtures/openalex-work.json", "utf8"));

function http(status: number, json: unknown): Http & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    getJson: (url) => (urls.push(url), Promise.resolve({ status, json })),
    getText: () => Promise.reject(new Error("unused")),
    getBytes: () => Promise.reject(new Error("unused")),
  };
}

test("fetchOpenAlex reads a work by DOI and rebuilds its abstract, sending no contact details", async () => {
  const h = http(200, work);
  const m = await fetchOpenAlex(h, { doi: "10.48550/arxiv.1706.03762" });
  expect(h.urls).toEqual(["https://api.openalex.org/works/doi:10.48550/arxiv.1706.03762"]);
  expect(m).toMatchObject({ title: "Attention Is All You Need", year: 2017, arxiv: "1706.03762", doi: "10.48550/arxiv.1706.03762" });
  expect(m?.authors[0]).toBe("Ashish Vaswani");
  expect(m?.abstract?.startsWith("The dominant sequence transduction models are based on complex recurrent")).toBe(true);
});

test("fetchOpenAlex: arXiv papers are asked by arXiv's DOI; unknown or failed lookups are null", async () => {
  const h = http(200, work);
  await fetchOpenAlex(h, { arxiv: "1706.03762" });
  expect(h.urls).toEqual(["https://api.openalex.org/works/doi:10.48550/arxiv.1706.03762"]);
  expect(await fetchOpenAlex(http(404, null), { doi: "10.1/x" })).toBeNull();
  const broken = http(200, null);
  broken.getJson = () => Promise.reject(new Error("offline"));
  expect(await fetchOpenAlex(broken, { doi: "10.1/x" })).toBeNull();
});
