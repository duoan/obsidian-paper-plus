import { expect, test } from "vitest";
import { summarizeWithAgent } from "../src/ai/agentRun";
import type { AgentInfo, AgentRequest, AgentResult, AgentsBridge } from "../src/ai/bridge";
import { SUMMARY_SYSTEM_PROMPT, summaryInstruction, summaryJsonSchema, SummaryError, toBase64, MAX_PDF_PAGES } from "../src/ai/summary";
import { S } from "../src/strings";

const SUMMARY = { one_line: "o", summary: "s", problem: "p", method: "m", results: "r", limitations: "l", keywords: ["Attention"] };
const pdf = new TextEncoder().encode("%PDF-1.7 tiny").buffer;
const PDF_AGENT: AgentInfo = { id: "claude-code", name: "Claude Code", command: "claude", input: "pdf" };
const TEXT_AGENT: AgentInfo = { id: "codex", name: "Codex", command: "codex", input: "text" };

function bridge(result: AgentResult, seen: AgentRequest[] = []): AgentsBridge {
  return {
    version: 1,
    agents: [PDF_AGENT, TEXT_AGENT],
    find: () => null,
    run: async (_id, _path, request) => {
      seen.push(request);
      return result;
    },
  };
}
const paper = (text = "--- Page 1 ---\nSome paper text") => ({ pdf, text: async () => text });
const opts = { model: "m-1", knownConcepts: ["Attention"] };

test("a PDF agent gets the PDF and the instructions; a text agent gets the text in the prompt; both get system and schema", async () => {
  const seen: AgentRequest[] = [];
  await expect(summarizeWithAgent(bridge({ ok: true, output: SUMMARY }, seen), PDF_AGENT, "/c", paper(), opts)).resolves.toEqual(SUMMARY);
  await summarizeWithAgent(bridge({ ok: true, output: SUMMARY }, seen), TEXT_AGENT, "/x", paper(), opts);
  expect(seen[0]).toEqual({ model: "m-1", system: SUMMARY_SYSTEM_PROMPT, prompt: summaryInstruction(["Attention"]), pdfBase64: toBase64(pdf), schema: summaryJsonSchema() });
  expect(seen[1]?.pdfBase64).toBeUndefined();
  expect(seen[1]?.prompt).toContain("Some paper text");
  expect(seen[1]?.prompt).toContain(summaryInstruction(["Attention"]));
});

test("a scanned PDF (no text) never reaches a text agent", async () => {
  const seen: AgentRequest[] = [];
  await expect(summarizeWithAgent(bridge({ ok: true, output: SUMMARY }, seen), TEXT_AGENT, "/x", paper("--- Page 1 ---\n \n--- Page 2 ---"), opts)).rejects.toMatchObject({ reason: "no-text" });
  expect(seen).toEqual([]);
});

test("too large is refused before running", async () => {
  const seen: AgentRequest[] = [];
  await expect(summarizeWithAgent(bridge({ ok: true, output: SUMMARY }, seen), PDF_AGENT, "/c", { ...paper(), pages: MAX_PDF_PAGES + 1 }, opts)).rejects.toMatchObject({ reason: "too-large" });
  expect(seen).toEqual([]);
});

test("failures map to Paper+'s summary errors", async () => {
  const run = (r: AgentResult) => summarizeWithAgent(bridge(r), PDF_AGENT, "/c", paper(), opts);
  await expect(run({ ok: false, failure: "timeout", message: "" })).rejects.toMatchObject({ reason: "timeout" });
  await expect(run({ ok: false, failure: "agent", message: "not signed in" })).rejects.toMatchObject({ reason: "agent", detail: "not signed in" });
  await expect(run({ ok: false, failure: "agent-start", message: "ENOENT" })).rejects.toMatchObject({ reason: "agent-start", detail: S.summaryAgentStart("Claude Code", "/c", "ENOENT") });
});

test("the agent's output is checked: anything but a valid summary is unparsable", async () => {
  for (const output of [undefined, null, "text", { ...SUMMARY, keywords: "x" }]) {
    const e: unknown = await summarizeWithAgent(bridge({ ok: true, output }), PDF_AGENT, "/c", paper(), opts).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SummaryError);
    expect((e as SummaryError).reason).toBe("unparsable");
  }
});

test("an agent's refusal and cut-off answer keep Paper+'s own messages", async () => {
  await expect(summarizeWithAgent(bridge({ ok: false, failure: "refusal", message: "" }), PDF_AGENT, "/c", paper(), opts)).rejects.toMatchObject({ reason: "refusal" });
  await expect(summarizeWithAgent(bridge({ ok: false, failure: "max_tokens", message: "" }), PDF_AGENT, "/c", paper(), opts)).rejects.toMatchObject({ reason: "max_tokens" });
});
