import { describe, expect, test } from "vitest";
import {
  chooseSummaryBackend,
  claudeCodeArgs,
  claudeCodeEnv,
  claudeCodeInput,
  claudeCodePath,
  parseClaudeCodeOutput,
  summarizeWithClaudeCode,
} from "../src/ai/claudeCode";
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
      expect((e as SummaryError).reason).toBe("claude-code");
      expect((e as SummaryError).detail).toBe("Credit balance is too low");
    }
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
      expect.objectContaining({ reason: "claude-code", detail: "Error: Invalid API key · Please run /login" }) as Error,
    );
  });

  test("an answer that doesn't fit the schema is unparsable", () => {
    expect(() => parseClaudeCodeOutput(result({ structured_output: { one_line: "x" } }), "")).toThrow(
      expect.objectContaining({ reason: "unparsable" }) as Error,
    );
  });
});

describe("claudeCodePath", () => {
  const home = "/Users/me";
  const existing = (...paths: string[]) => (p: string) => paths.includes(p);

  test("finds Claude Code in the usual install places, the native installer's first", () => {
    expect(claudeCodePath("", home, existing("/opt/homebrew/bin/claude", "/Users/me/.local/bin/claude"), "darwin")).toBe("/Users/me/.local/bin/claude");
    expect(claudeCodePath("", home, existing("/opt/homebrew/bin/claude"), "darwin")).toBe("/opt/homebrew/bin/claude");
    expect(claudeCodePath("", home, existing("/usr/local/bin/claude"), "linux")).toBe("/usr/local/bin/claude");
    expect(claudeCodePath("", home, existing(), "darwin")).toBeNull();
  });

  test("a path set in settings wins, with ~ expanded; a set path that doesn't exist finds nothing", () => {
    expect(claudeCodePath("~/bin/claude", home, existing("/Users/me/bin/claude", "/Users/me/.local/bin/claude"), "darwin")).toBe("/Users/me/bin/claude");
    expect(claudeCodePath(" /opt/claude ", home, existing("/opt/claude"), "darwin")).toBe("/opt/claude");
    expect(claudeCodePath("/nope/claude", home, existing("/Users/me/.local/bin/claude"), "darwin")).toBeNull();
  });

  test("on Windows only the native claude.exe is looked for", () => {
    expect(claudeCodePath("", "C:\\Users\\me", existing("C:\\Users\\me\\.local\\bin\\claude.exe"), "win32")).toBe("C:\\Users\\me\\.local\\bin\\claude.exe");
  });
});

test("claudeCodeEnv: PATH leads with the program's folder and common bin folders (Obsidian started from the Dock has a bare PATH); nesting markers are dropped", () => {
  const env = claudeCodeEnv({ PATH: "/usr/bin:/bin", HOME: "/Users/me", CLAUDECODE: "1" }, "/Users/me/.npm/bin/claude", "darwin");
  expect(env.PATH?.split(":")).toEqual(["/Users/me/.npm/bin", "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"]);
  expect(env.HOME).toBe("/Users/me");
  expect(env.CLAUDECODE).toBeUndefined();
});

describe("chooseSummaryBackend", () => {
  const cli = "/Users/me/.local/bin/claude";
  test("automatic: Claude Code on a computer that has it, else the API key", () => {
    expect(chooseSummaryBackend("auto", { desktop: true, claudeCode: cli, apiKey: true })).toEqual({ kind: "claude-code", path: cli });
    expect(chooseSummaryBackend("auto", { desktop: true, claudeCode: null, apiKey: true })).toEqual({ kind: "api" });
    expect(chooseSummaryBackend("auto", { desktop: true, claudeCode: null, apiKey: false })).toEqual({ kind: "missing", what: "either" });
    expect(chooseSummaryBackend("auto", { desktop: false, claudeCode: null, apiKey: true })).toEqual({ kind: "api" });
    expect(chooseSummaryBackend("auto", { desktop: false, claudeCode: null, apiKey: false })).toEqual({ kind: "missing", what: "key" });
  });

  test("an explicit choice is kept on the computer; on iPad (settings synced from the Mac) Claude Code falls back to the key", () => {
    expect(chooseSummaryBackend("claude-code", { desktop: true, claudeCode: null, apiKey: true })).toEqual({ kind: "missing", what: "claude-code" });
    expect(chooseSummaryBackend("claude-code", { desktop: false, claudeCode: null, apiKey: true })).toEqual({ kind: "api" });
    expect(chooseSummaryBackend("api", { desktop: true, claudeCode: cli, apiKey: false })).toEqual({ kind: "missing", what: "key" });
  });
});

describe("summarizeWithClaudeCode", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7 tiny").buffer;

  test("sends the PDF on stdin and returns the parsed summary", async () => {
    let sent = "";
    const summary = await summarizeWithClaudeCode(pdf, { model: "claude-opus-5-5", knownConcepts: [] }, async (_args, input) => {
      sent = input;
      return { code: 0, stdout: [init, result({ structured_output: SUMMARY })].join("\n"), stderr: "", timedOut: false };
    });
    expect(summary).toEqual(SUMMARY);
    expect(sent).toContain(btoa("%PDF-1.7 tiny"));
  });

  test("a PDF over the limit is refused before Claude Code runs; a run that times out says so", async () => {
    let ran = false;
    const run = async () => {
      ran = true;
      return { code: null, stdout: "", stderr: "", timedOut: true };
    };
    await expect(summarizeWithClaudeCode(pdf, { model: "m", knownConcepts: [], pages: 601 }, run)).rejects.toMatchObject({ reason: "too-large" });
    expect(ran).toBe(false);
    await expect(summarizeWithClaudeCode(pdf, { model: "m", knownConcepts: [] }, run)).rejects.toMatchObject({ reason: "timeout" });
  });
});
