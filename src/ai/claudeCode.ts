import { jsonLines, lastLine, parseJson, unixCandidates, type AgentSpec } from "./agent";
import { SummaryError, SummarySchema, summaryContent, summaryJsonSchema, type PaperSummary } from "./summary";
import { S } from "../strings";

const SYSTEM_PROMPT = "You summarize research papers for a researcher's knowledge base. Give the answer only as the structured output.";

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

/** The stream-json line Claude Code reads on stdin: the same message the API route sends, PDF included. */
export function claudeCodeInput(pdfBase64: string, knownConcepts: string[]): string {
  return `${JSON.stringify({ type: "user", message: { role: "user", content: summaryContent(pdfBase64, knownConcepts) } })}\n`;
}

/**
 * The summary from Claude Code's final result message. An error result (no credit, not signed in, a turn or
 * budget limit) throws "agent" with Claude Code's own words; with no result at all, its last stderr line says why.
 * "No credit" while Claude Code uses an API key (its init message's apiKeySource) also says how to switch to a
 * Claude subscription: a `/login` with the Console leaves an API key that is used even by subscribers.
 */
export function parseClaudeCodeOutput(stdout: string, stderr: string): PaperSummary {
  const messages = jsonLines(stdout);
  const res = messages.filter((m) => m.type === "result").pop();
  if (!res) throw new SummaryError("agent", lastLine(stderr) ?? "it stopped without an answer.");
  if (res.stop_reason === "refusal") throw new SummaryError("refusal");
  if (res.stop_reason === "max_tokens") throw new SummaryError("max_tokens");
  if (res.is_error === true || (typeof res.subtype === "string" && res.subtype !== "success")) {
    const said = typeof res.result === "string" ? res.result.trim() : "";
    const errors = Array.isArray(res.errors) ? res.errors.filter((e): e is string => typeof e === "string") : [];
    const keySource = messages.find((m) => m.type === "system" && m.subtype === "init")?.apiKeySource;
    const onApiKey = typeof keySource === "string" && keySource !== "none";
    const hint = onApiKey && /credit balance/i.test(said) ? ` ${S.claudeCodeOnApiKey}` : "";
    throw new SummaryError("agent", (said || errors.join("; ") || String(res.subtype)) + hint);
  }
  const parsed = SummarySchema.safeParse(res.structured_output ?? parseJson(res.result));
  if (!parsed.success) throw new SummaryError("unparsable");
  return parsed.data;
}

export const claudeCodeAgent: AgentSpec = {
  id: "claude-code",
  name: "Claude Code",
  command: "claude",
  input: "pdf",
  candidates: (home, platform) =>
    platform === "win32" ? [`${home}\\.local\\bin\\claude.exe`] : [`${home}/.local/bin/claude`, `${home}/.claude/local/claude`, ...unixCandidates(home, "claude").slice(1)],
  job: ({ pdfBase64, knownConcepts, model }) => ({ args: claudeCodeArgs({ model }), stdin: claudeCodeInput(pdfBase64 ?? "", knownConcepts) }),
  parse: parseClaudeCodeOutput,
};
