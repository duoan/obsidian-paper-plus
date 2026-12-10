import { requestUrl } from "obsidian";

export interface Http {
  getJson(url: string, headers?: Record<string, string>): Promise<{ status: number; json: unknown }>;
  getText(url: string, headers?: Record<string, string>): Promise<{ status: number; text: string }>;
  getBytes(url: string): Promise<{ status: number; bytes: ArrayBuffer; contentType?: string }>;
}

/** Run a request with a timeout (requestUrl has none of its own). */
async function withTimeout<T>(request: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    return await Promise.race([request, timeout]);
  } finally {
    window.clearTimeout(timer);
  }
}

/** Http over Obsidian's requestUrl (no CORS limits, works on mobile), with a timeout (longer for downloads). */
export function obsidianHttp(timeoutMs = 8000, downloadTimeoutMs = 120000): Http {
  return {
    async getText(url, headers) {
      const res = await withTimeout(requestUrl({ url, headers, throw: false }), timeoutMs);
      return { status: res.status, text: res.text };
    },
    async getBytes(url) {
      const res = await withTimeout(requestUrl({ url, throw: false }), downloadTimeoutMs);
      const type = Object.entries(res.headers).find(([k]) => k.toLowerCase() === "content-type")?.[1];
      return { status: res.status, bytes: res.arrayBuffer, ...(type ? { contentType: type } : {}) };
    },
    async getJson(url, headers) {
      const res = await withTimeout(requestUrl({ url, headers, throw: false }), timeoutMs);
      let json: unknown = null;
      try {
        json = res.json as unknown;
      } catch {
        json = null; // not JSON (e.g. an HTML error page)
      }
      return { status: res.status, json };
    },
  };
}
