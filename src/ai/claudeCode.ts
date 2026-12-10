import { z } from "zod";
import type { ProcessResult } from "./process";
import { checkPdfLimits, SummaryError, SummarySchema, summaryContent, toBase64, type PaperSummary } from "./summary";

/** How summaries reach Claude: "auto" uses Claude Code on a computer that has it, else the API key. */
export type SummaryBackendSetting = "auto" | "claude-code" | "api";
export const SUMMARY_BACKENDS: readonly SummaryBackendSetting[] = ["auto", "claude-code", "api"];

export type SummaryBackend = { kind: "claude-code"; path: string } | { kind: "api" } | { kind: "missing"; what: "claude-code" | "key" | "either" };

/** Long PDFs on a large model can take a few minutes; past this the run is stopped. */
export const CLAUDE_CODE_TIMEOUT_MS = 10 * 60_000;

const SYSTEM_PROMPT = "You summarize research papers for a researcher's knowledge base. Give the answer only as the structured output.";

function summaryJsonSchema(): Record<string, unknown> {
  const schema: Record<string, unknown> = { ...z.toJSONSchema(SummarySchema) };
  delete schema.$schema;
  return schema;
}

/**
 * Claude Code's arguments for one summary: a single print-mode turn over stream-json, answering in the summary
 * schema. It gets no tools, MCP servers, settings files (so no hooks), slash commands or saved session: it can
 * only read the message it is sent. Not --bare, which would ignore the user's Claude Code sign-in.
 */
export function claudeCodeArgs(opts: { model: string }): string[] {
  return [
    "-p",
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--verbose",
    "--model", opts.model,
    "--effort", "medium",
    "--json-schema", JSON.stringify(summaryJsonSchema()),
    "--system-prompt", SYSTEM_PROMPT,
    "--tools", "",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--disable-slash-commands",
    "--no-session-persistence",
    "--max-turns", "3",
    "--max-budget-usd", "5",
  ];
}

/** The stream-json line Claude Code reads on stdin: the same message the API route sends. */
export function claudeCodeInput(pdfBase64: string, knownConcepts: string[]): string {
  return `${JSON.stringify({ type: "user", message: { role: "user", content: summaryContent(pdfBase64, knownConcepts) } })}\n`;
}

function parseJson(text: unknown): unknown {
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * The summary from Claude Code's stream-json output, read from its final result message. An error result
 * (no credit, not signed in, a turn or budget limit) throws "claude-code" with Claude Code's own words; with no
 * result message at all, the last line it wrote to stderr says why.
 */
export function parseClaudeCodeOutput(stdout: string, stderr: string): PaperSummary {
  let res: Record<string, unknown> | undefined;
  for (const raw of stdout.split("\n")) {
    const msg = parseJson(raw.trim()) as Record<string, unknown> | undefined;
    if (msg && typeof msg === "object" && msg.type === "result") res = msg;
  }
  if (!res) {
    const last = stderr.split("\n").map((l) => l.trim()).filter(Boolean).pop();
    throw new SummaryError("claude-code", last ?? "it stopped without an answer.");
  }
  if (res.stop_reason === "refusal") throw new SummaryError("refusal");
  if (res.stop_reason === "max_tokens") throw new SummaryError("max_tokens");
  if (res.is_error === true || (typeof res.subtype === "string" && res.subtype !== "success")) {
    const said = typeof res.result === "string" ? res.result.trim() : "";
    const errors = Array.isArray(res.errors) ? res.errors.filter((e): e is string => typeof e === "string") : [];
    throw new SummaryError("claude-code", said || errors.join("; ") || String(res.subtype));
  }
  const parsed = SummarySchema.safeParse(res.structured_output ?? parseJson(res.result));
  if (!parsed.success) throw new SummaryError("unparsable");
  return parsed.data;
}

/**
 * Where Claude Code is: the path set in settings (with ~ expanded) if it exists, else the first of the usual
 * install places that does. The native installer's ~/.local/bin comes first.
 */
export function claudeCodePath(configured: string, home: string, exists: (path: string) => boolean, platform: string): string | null {
  const set = configured.trim();
  if (set) {
    const path = set === "~" ? home : set.startsWith("~/") ? `${home}${set.slice(1)}` : set;
    return exists(path) ? path : null;
  }
  const candidates =
    platform === "win32"
      ? [`${home}\\.local\\bin\\claude.exe`]
      : [`${home}/.local/bin/claude`, `${home}/.claude/local/claude`, "/opt/homebrew/bin/claude", "/usr/local/bin/claude", "/usr/bin/claude"];
  return candidates.find(exists) ?? null;
}

/**
 * Claude Code's environment. Obsidian started from the Dock has a bare PATH, and an npm-installed claude needs
 * node, so PATH leads with the program's own folder and the usual bin folders. Markers of a running Claude Code
 * session are dropped so the run isn't treated as nested.
 */
export function claudeCodeEnv(env: Record<string, string | undefined>, bin: string, platform: string): Record<string, string | undefined> {
  const sep = platform === "win32" ? ";" : ":";
  const dir = bin.slice(0, Math.max(bin.lastIndexOf("/"), bin.lastIndexOf("\\")));
  const lead = platform === "win32" ? [dir] : [dir, "/opt/homebrew/bin", "/usr/local/bin"];
  const path = [...new Set([...lead, ...(env.PATH ?? "").split(sep)].filter(Boolean))].join(sep);
  const out: Record<string, string | undefined> = { ...env, PATH: path };
  delete out.CLAUDECODE;
  delete out.CLAUDE_CODE_ENTRYPOINT;
  return out;
}

/**
 * Which route a summary takes. On iPad (no programs to run) it is always the API key, whatever was chosen on the
 * Mac, since settings sync. An explicit "Claude Code" on a computer without it is reported, not silently swapped.
 */
export function chooseSummaryBackend(
  setting: SummaryBackendSetting,
  env: { desktop: boolean; claudeCode: string | null; apiKey: boolean },
): SummaryBackend {
  if (setting === "api" || !env.desktop) return env.apiKey ? { kind: "api" } : { kind: "missing", what: "key" };
  if (env.claudeCode) return { kind: "claude-code", path: env.claudeCode };
  if (setting === "claude-code") return { kind: "missing", what: "claude-code" };
  return env.apiKey ? { kind: "api" } : { kind: "missing", what: "either" };
}

export type RunClaudeCode = (args: string[], input: string) => Promise<ProcessResult>;

/** Summarize a PDF through Claude Code: the same prompt and schema as the API route, the same failures. */
export async function summarizeWithClaudeCode(
  pdf: ArrayBuffer,
  opts: { model: string; knownConcepts: string[]; pages?: number },
  run: RunClaudeCode,
): Promise<PaperSummary> {
  checkPdfLimits(pdf, opts.pages);
  const result = await run(claudeCodeArgs(opts), claudeCodeInput(toBase64(pdf), opts.knownConcepts));
  if (result.timedOut) throw new SummaryError("timeout");
  return parseClaudeCodeOutput(result.stdout, result.stderr);
}
