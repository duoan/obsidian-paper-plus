/** Local agents that can write a summary with the account they are signed in to (run by Paper+ Agents). */
export type AgentId = "claude-code" | "codex" | "antigravity";
export const AGENT_IDS: readonly AgentId[] = ["claude-code", "codex", "antigravity"];

/** How summaries reach a model: "auto" uses the first agent Paper+ Agents finds, else the Claude API key. */
export type SummaryBackendSetting = "auto" | AgentId | "api";
export const SUMMARY_BACKENDS: readonly SummaryBackendSetting[] = ["auto", ...AGENT_IDS, "api"];

/** Names Paper+ shows even when Paper+ Agents isn't there (settings, notices). */
export const AGENT_LABELS: Record<AgentId, { name: string; command: string }> = {
  "claude-code": { name: "Claude Code", command: "claude" },
  codex: { name: "Codex", command: "codex" },
  antigravity: { name: "Antigravity", command: "agy" },
};
