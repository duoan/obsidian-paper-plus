import { expect, test } from "vitest";
import { requestUrlFetch, type RequestUrlLike } from "../src/ai/fetch";

test("requestUrlFetch passes method, headers and string body, and maps the answer to a Response", async () => {
  const seen: unknown[] = [];
  const requestUrl: RequestUrlLike = (p) => {
    seen.push(p);
    return Promise.resolve({ status: 429, headers: { "retry-after": "3", "content-type": "application/json" }, arrayBuffer: new TextEncoder().encode('{"error":"slow"}').buffer });
  };
  const fetch = requestUrlFetch(requestUrl);
  const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: new Headers({ "x-api-key": "k", "content-type": "application/json" }), body: '{"a":1}' });
  expect(seen).toEqual([{ url: "https://api.anthropic.com/v1/messages", method: "POST", headers: { "x-api-key": "k", "content-type": "application/json" }, body: '{"a":1}', throw: false }]);
  expect(res.status).toBe(429);
  expect(res.headers.get("retry-after")).toBe("3");
  expect(await res.json()).toEqual({ error: "slow" });
});

test("requestUrlFetch: GET without a body, URL objects and header arrays; non-string bodies are refused", async () => {
  const seen: unknown[] = [];
  const fetch = requestUrlFetch((p) => (seen.push(p), Promise.resolve({ status: 200, headers: {}, arrayBuffer: new ArrayBuffer(0) })));
  await fetch(new URL("https://example.com/x"), { headers: [["a", "1"]] });
  expect(seen[0]).toEqual({ url: "https://example.com/x", method: "GET", headers: { a: "1" }, throw: false });
  await expect(fetch("https://example.com", { method: "POST", body: new Blob(["x"]) })).rejects.toThrow();
});
