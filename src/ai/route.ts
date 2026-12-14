import { AGENT_IDS, type AgentId, type SummaryBackendSetting } from "./agentIds";
import type { AgentsState } from "./bridge";
import { S } from "../strings";

export type SummaryBackend =
  | { kind: "agent"; agent: AgentId; path: string }
  /** `instead`: the saved agent this device can't run (a phone or tablet), named in the notice. */
  | { kind: "api"; instead?: AgentId }
  | { kind: "missing"; what: "key" | "either" | "outdated" | AgentId }
  | { kind: "missing"; what: "add-on"; agent: AgentId | null };

/**
 * Which route a summary takes. On desktop a chosen agent is used or reported, never silently swapped for the API
 * key; on a phone or tablet, where agents can't run, a chosen agent (synced from a computer) falls back to the key.
 */
export function chooseSummaryBackend(
  setting: SummaryBackendSetting,
  env: { agents: AgentsState; found: Partial<Record<AgentId, string>>; apiKey: boolean; mobile: boolean },
): SummaryBackend {
  if (setting === "api") return env.apiKey ? { kind: "api" } : { kind: "missing", what: "key" };
  if (setting !== "auto") {
    if (env.mobile) return env.apiKey ? { kind: "api", instead: setting } : { kind: "missing", what: "key" };
    if (env.agents === "outdated") return { kind: "missing", what: "outdated" };
    if (env.agents === "missing") return { kind: "missing", what: "add-on", agent: setting };
    const path = env.found[setting];
    return path ? { kind: "agent", agent: setting, path } : { kind: "missing", what: setting };
  }
  if (env.agents === "connected" && !env.mobile) {
    for (const agent of AGENT_IDS) {
      const path = env.found[agent];
      if (path) return { kind: "agent", agent, path };
    }
    return env.apiKey ? { kind: "api" } : { kind: "missing", what: "either" };
  }
  // Paper+ Agents is installed but doesn't match: its agents may be what "auto" meant, so say so rather than bill the key.
  if (env.agents === "outdated" && !env.mobile) return { kind: "missing", what: "outdated" };
  if (env.apiKey) return { kind: "api" };
  if (env.mobile) return { kind: "missing", what: "key" };
  return { kind: "missing", what: "add-on", agent: null };
}

/**
 * Whether to show, once per device, that local agents moved to Paper+ Agents: on desktop, without the add-on
 * (one that doesn't match is already installed), when summaries may have used an agent (a chosen one, or "auto"),
 * and not shown before.
 */
export function agentsNoticeDue(env: { mobile: boolean; agents: AgentsState; setting: SummaryBackendSetting; shown: boolean }): boolean {
  return !env.mobile && env.agents === "missing" && env.setting !== "api" && !env.shown;
}

/** The settings hint about Paper+ Agents (desktop only: it doesn't run on a phone or tablet); null when none is due. */
export function agentsHint(env: { mobile: boolean; agents: AgentsState }): string | null {
  if (env.mobile || env.agents === "connected") return null;
  return env.agents === "outdated" ? S.summaryAddOnOutdated : S.settingAgentsAddOn;
}
