import { describe, expect, test } from "vitest";
import { claudeCodeAgent, claudeCodeArgs, claudeCodeInput, parseClaudeCodeOutput } from "../src/ai/claudeCode";
import { SummaryError, type PaperSummary } from "../src/ai/summary";

const SUMMARY: PaperSummary = {
  one_line: "Attention replaces recurrence.",
  summary: "A model built only from attention.",
  problem: "Recurrence is slow to train.",
  method: "Multi-head self-attention.",
  results: "28.4 BLEU on WMT14 En-De.",
  limitations: "Quadratic in sequence length.",
  keywords: ["Transformer", "Self-Attention"],
};

const line = (o: unknown): string => JSON.stringify(o);
const init = line({ type: "system", subtype: "init", tools: ["StructuredOutput"], mcp_servers: [] });
const result = (extra: Record<string, unknown>): string =>
  line({ type: "result", subtype: "success", is_error: false, result: "", stop_reason: "end_turn", num_turns: 2, ...extra });

describe("claudeCodeArgs", () => {
  const args = claudeCodeArgs({ model: "claude-opus-5-5" });
  const after = (flag: string): string | undefined => args[args.indexOf(flag) + 1];

  test("prints once, reads and writes stream-json, with the model and medium effort", () => {
    expect(args[0]).toBe("-p");
    expect(after("--input-format")).toBe("stream-json");
    expect(after("--output-format")).toBe("stream-json");
    expect(args).toContain("--verbose"); // the CLI requires it for stream-json output
    expect(after("--model")).toBe("claude-opus-5-5");
    expect(after("--effort")).toBe("medium");
  });

  test("Claude Code gets no tools, no MCP servers, no settings or hooks, no slash commands, and keeps no session", () => {
    expect(after("--tools")).toBe("");
    expect(args).toContain("--strict-mcp-config");
    expect(after("--setting-sources")).toBe("");
    expect(args).toContain("--disable-slash-commands");
    expect(args).toContain("--no-session-persistence");
    expect(args).not.toContain("--mcp-config");
  });

  test("never --bare, which ignores the user's Claude Code sign-in", () => {
    expect(args).not.toContain("--bare");
  });

  test("the answer must match the summary schema; turns and spend are capped", () => {
    const schema = JSON.parse(after("--json-schema") ?? "{}") as { type: string; required: string[] };
    expect(schema.type).toBe("object");
    expect(schema.required).toEqual(["one_line", "summary", "problem", "method", "results", "limitations", "keywords"]);
    expect(Number(after("--max-turns"))).toBeGreaterThan(0);
    expect(Number(after("--max-budget-usd"))).toBeGreaterThan(0);
  });
});

test("claudeCodeInput: one stream-json user message with the PDF first, then the instructions and known concepts", () => {
  const text = claudeCodeInput("JVBERi0=", ["Mixture of Experts"]);
  expect(text.endsWith("\n")).toBe(true);
  expect(text.trimEnd().includes("\n")).toBe(false);
  const msg = JSON.parse(text) as { type: string; message: { role: string; content: { type: string; source?: unknown; text?: string }[] } };
  expect(msg.type).toBe("user");
  expect(msg.message.role).toBe("user");
  expect(msg.message.content[0]).toEqual({ type: "document", source: { type: "base64", media_type: "application/pdf", data: "JVBERi0=" } });
  expect(msg.message.content[1]?.text).toContain("Summarize this paper");
  expect(msg.message.content[1]?.text).toContain('"Mixture of Experts"');
});

describe("parseClaudeCodeOutput", () => {
  test("reads the structured output of the result message", () => {
    expect(parseClaudeCodeOutput([init, result({ structured_output: SUMMARY })].join("\n"), "")).toEqual(SUMMARY);
  });

  test("falls back to JSON in the result text, and skips lines that aren't JSON", () => {
    expect(parseClaudeCodeOutput(["warning: something", init, result({ result: JSON.stringify(SUMMARY) })].join("\n"), "")).toEqual(SUMMARY);
  });

  test("an error result (e.g. no credit) says what Claude Code said", () => {
    const out = [init, line({ type: "result", subtype: "success", is_error: true, result: "Credit balance is too low", num_turns: 1 })].join("\n");
    expect(() => parseClaudeCodeOutput(out, "")).toThrow(SummaryError);
    try {
      parseClaudeCodeOutput(out, "");
    } catch (e) {
      expect((e as SummaryError).reason).toBe("agent");
      expect((e as SummaryError).detail).toBe("Credit balance is too low");
    }
  });

  test("no credit while signed in with an API key: says so and how to use a Claude subscription instead", () => {
    const initKey = line({ type: "system", subtype: "init", tools: ["StructuredOutput"], apiKeySource: "/login managed key" });
    const out = [initKey, line({ type: "result", subtype: "success", is_error: true, result: "Credit balance is too low", num_turns: 1 })].join("\n");
    expect(() => parseClaudeCodeOutput(out, "")).toThrow(SummaryError);
    try {
      parseClaudeCodeOutput(out, "");
    } catch (e) {
      const detail = (e as SummaryError).detail ?? "";
      expect(detail.startsWith("Credit balance is too low")).toBe(true);
      expect(detail).toContain("API key");
      expect(detail).toContain("claude auth login --claudeai");
    }
  });

  test("signed in with a Claude subscription, other errors are passed on as they are", () => {
    const initSub = line({ type: "system", subtype: "init", tools: ["StructuredOutput"], apiKeySource: "none" });
    const out = [initSub, line({ type: "result", subtype: "success", is_error: true, result: "Credit balance is too low", num_turns: 1 })].join("\n");
    expect(() => parseClaudeCodeOutput(out, "")).toThrow(expect.objectContaining({ detail: "Credit balance is too low" }) as Error);
    const initKey = line({ type: "system", subtype: "init", tools: ["StructuredOutput"], apiKeySource: "/login managed key" });
    const other = [initKey, line({ type: "result", subtype: "success", is_error: true, result: "Invalid API key", num_turns: 1 })].join("\n");
    expect(() => parseClaudeCodeOutput(other, "")).toThrow(expect.objectContaining({ detail: "Invalid API key" }) as Error);
  });

  test("an error subtype without text (turn or budget limit) is named", () => {
    const out = line({ type: "result", subtype: "error_max_turns", is_error: true, num_turns: 3 });
    expect(() => parseClaudeCodeOutput(out, "")).toThrow(/error_max_turns/);
  });

  test("a refusal and a cut-off answer map to the same failures as the API", () => {
    expect(() => parseClaudeCodeOutput(result({ stop_reason: "refusal" }), "")).toThrow(expect.objectContaining({ reason: "refusal" }) as Error);
    expect(() => parseClaudeCodeOutput(result({ stop_reason: "max_tokens" }), "")).toThrow(expect.objectContaining({ reason: "max_tokens" }) as Error);
  });

  test("no result message: the last line Claude Code wrote to stderr explains why", () => {
    expect(() => parseClaudeCodeOutput(init, "starting\nError: Invalid API key · Please run /login\n")).toThrow(
      expect.objectContaining({ reason: "agent", detail: "Error: Invalid API key · Please run /login" }) as Error,
    );
  });

  test("an answer that doesn't fit the schema is unparsable", () => {
    expect(() => parseClaudeCodeOutput(result({ structured_output: { one_line: "x" } }), "")).toThrow(
      expect.objectContaining({ reason: "unparsable" }) as Error,
    );
  });
});

test("claudeCodeAgent: reads the PDF itself, with Claude's model; the job is the stream-json line on stdin", () => {
  expect(claudeCodeAgent.input).toBe("pdf");
  const job = claudeCodeAgent.job({ pdfBase64: "JVBERi0=", knownConcepts: [], model: "claude-opus-5-5", dir: "/tmp/pp-1" });
  expect(job.args).toEqual(claudeCodeArgs({ model: "claude-opus-5-5" }));
  expect(job.stdin).toBe(claudeCodeInput("JVBERi0=", []));
});
