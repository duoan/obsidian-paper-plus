import { requestUrl } from "obsidian";

export interface Http {
  getJson(url: string, headers?: Record<string, string>): Promise<{ status: number; json: unknown }>;
}

/** Http over Obsidian's requestUrl (no CORS limits, works on mobile), with a timeout. */
export function obsidianHttp(timeoutMs = 8000): Http {
  return {
    async getJson(url, headers) {
      let timer: number | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs} ms`)), timeoutMs);
      });
      try {
        const res = await Promise.race([requestUrl({ url, headers, throw: false }), timeout]);
        let json: unknown = null;
        try {
          json = res.json as unknown;
        } catch {
          json = null; // not JSON (e.g. an HTML error page)
        }
        return { status: res.status, json };
      } finally {
        window.clearTimeout(timer);
      }
    },
  };
}
