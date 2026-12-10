import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { ArxivClient, parseArxivAtom } from "../src/library/arxiv";
import type { Http } from "../src/net/http";

const xml = readFileSync("tests/fixtures/arxiv-1706.03762.xml", "utf8");

test("parseArxivAtom reads the paper's metadata", () => {
  const m = parseArxivAtom(xml);
  expect(m?.title).toBe("Attention Is All You Need");
  expect(m?.authors).toHaveLength(8);
  expect(m?.authors[0]).toBe("Ashish Vaswani");
  expect(m?.year).toBe(2017);
  expect(m?.arxiv).toBe("1706.03762");
  expect(m?.abstract?.startsWith("The dominant sequence transduction models")).toBe(true);
  expect(m?.url).toBe("https://arxiv.org/abs/1706.03762");
  expect(m?.pdfUrl).toBe("https://arxiv.org/pdf/1706.03762");
});

const feed = (entry: string) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">${entry}</feed>`;

test("parseArxivAtom: no entry or an error entry is null; titles are unwrapped; DOI and journal come through", () => {
  expect(parseArxivAtom(feed(""))).toBeNull();
  expect(parseArxivAtom(feed("<entry><id>http://arxiv.org/api/errors#incorrect_id_format_for_1706</id><title>Error</title><summary>incorrect id format</summary></entry>"))).toBeNull();
  const m = parseArxivAtom(
    feed(`<entry><id>http://arxiv.org/abs/hep-th/9901001v2</id><title>Deep
      Learning &amp; Friends: &lt;A&gt; Study</title><summary> x </summary><published>1999-01-04T00:00:00Z</published>
      <author><name>A. B&#233;rard</name></author><arxiv:doi>10.1000/XYZ.1</arxiv:doi><arxiv:journal_ref>Phys. Rev. D 60 (1999)</arxiv:journal_ref></entry>`),
  );
  expect(m).toMatchObject({ title: "Deep Learning & Friends: <A> Study", arxiv: "hep-th/9901001", year: 1999, authors: ["A. Bérard"], doi: "10.1000/xyz.1", venue: "Phys. Rev. D 60 (1999)" });
});

function fakeHttp(status = 200, text = xml): Http & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    getJson: () => Promise.reject(new Error("unused")),
    getText: (url) => (calls.push(url), Promise.resolve({ status, text })),
    getBytes: () => Promise.reject(new Error("unused")),
  };
}

test("ArxivClient asks the arXiv API by id and spaces requests at least 3 s apart", async () => {
  let now = 0;
  const started: number[] = [];
  const inner = fakeHttp();
  const http = { ...inner, getText: (url: string) => (started.push(now), inner.getText(url)) };
  const timers = { set: (cb: () => void, ms: number) => ((now += ms), cb(), 1), clear: () => undefined };
  const client = new ArxivClient(http, timers, () => now);
  expect((await client.fetch("1706.03762"))?.title).toBe("Attention Is All You Need");
  await client.fetch("hep-th/9901001");
  expect(started).toEqual([0, 3000]);
  expect(inner.calls[0]).toBe("https://export.arxiv.org/api/query?id_list=1706.03762");
  expect(inner.calls[1]).toBe("https://export.arxiv.org/api/query?id_list=hep-th/9901001");
});

test("ArxivClient: a failed or refused request is null", async () => {
  const timers = { set: (cb: () => void) => (cb(), 1), clear: () => undefined };
  expect(await new ArxivClient(fakeHttp(503), timers, () => 0).fetch("1706.03762")).toBeNull();
  const broken = fakeHttp();
  broken.getText = () => Promise.reject(new Error("offline"));
  expect(await new ArxivClient(broken, timers, () => 0).fetch("1706.03762")).toBeNull();
});
