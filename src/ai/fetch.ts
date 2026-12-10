/** The part of Obsidian's requestUrl that the SDK's fetch needs. */
export type RequestUrlLike = (params: {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  throw: false;
}) => Promise<{ status: number; headers: Record<string, string>; arrayBuffer: ArrayBuffer }>;

/**
 * A fetch for the Anthropic SDK that goes through Obsidian's requestUrl, which isn't subject to CORS
 * and works the same on desktop and mobile. Bodies must be strings (the SDK sends JSON).
 */
export function requestUrlFetch(requestUrl: RequestUrlLike): (input: string | URL | Request, init?: RequestInit) => Promise<Response> {
  return async (input, init = {}) => {
    const request = typeof input === "object" && !(input instanceof URL) ? input : null;
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init.method ?? request?.method ?? "GET").toUpperCase();
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, name) => {
      headers[name] = value;
    });
    if (init.body !== undefined && init.body !== null && typeof init.body !== "string") {
      throw new TypeError("Paper Plus: only text request bodies are supported");
    }
    const res = await requestUrl({ url, method, headers, ...(typeof init.body === "string" ? { body: init.body } : {}), throw: false });
    const noBody = [101, 204, 205, 304].includes(res.status);
    return new Response(noBody ? null : res.arrayBuffer, { status: res.status, headers: res.headers });
  };
}
