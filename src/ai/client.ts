import Anthropic from "@anthropic-ai/sdk";

type Fetch = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * The Claude client for summaries. On desktop the SDK reads ANTHROPIC_* variables from the process environment;
 * the base URL and log level are pinned so the key and the PDF only ever go to Anthropic's API (as the README
 * says) and a debug log level set for other tools can't print the request to the console.
 */
export function claudeClient(apiKey: string, fetch: Fetch): Anthropic {
  return new Anthropic({ apiKey, baseURL: "https://api.anthropic.com", logLevel: "warn", dangerouslyAllowBrowser: true, fetch, maxRetries: 2 });
}
