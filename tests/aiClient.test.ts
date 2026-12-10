import { afterEach, expect, test } from "vitest";
import { claudeClient } from "../src/ai/client";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

test("claudeClient talks to api.anthropic.com even when the desktop environment names another base URL", async () => {
  process.env.ANTHROPIC_BASE_URL = "https://proxy.example.com";
  const urls: string[] = [];
  const fetch = (url: string | URL | Request): Promise<Response> => {
    urls.push(url instanceof Request ? url.url : url.toString());
    return Promise.resolve(new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } }));
  };
  const client = claudeClient("sk-ant-test", fetch);
  await client.messages.create({ model: "claude-opus-5-5", max_tokens: 1, messages: [{ role: "user", content: "hi" }] });
  expect(urls).toHaveLength(1);
  expect(urls[0]?.startsWith("https://api.anthropic.com/")).toBe(true);
});
