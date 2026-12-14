import type { EventRef, Events } from "obsidian";
import type { AgentId } from "./agentIds";

/**
 * How Paper+ reaches local agents. They run in a separate desktop plugin, Paper+ Agents, because a plugin that
 * runs programs must be desktop-only and Paper+ also runs on iPad. The two find each other through workspace
 * events, in either load order: Paper+ asks once it has loaded, the add-on announces itself when it loads and
 * whenever asked, and says when it unloads.
 */
export const BRIDGE_VERSION = 1;
export const EVENT_READY = "paper-plus-agents:ready";
export const EVENT_GONE = "paper-plus-agents:gone";
export const EVENT_FIND = "paper-plus:find-agents";

export interface AgentInfo {
  id: AgentId;
  name: string;
  command: string;
  /** Claude Code reads the PDF itself; the others get its text. */
  input: "pdf" | "text";
}

/** Everything model-facing, built by Paper+; the add-on only decides how its program is asked. */
export interface AgentRequest {
  model: string;
  system: string;
  prompt: string;
  /** For agents that read the PDF. */
  pdfBase64?: string;
  /** JSON Schema the answer must match. */
  schema: Record<string, unknown>;
}

/**
 * The agent's structured answer (checked by Paper+), or why there is none: "agent" carries the agent's own words;
 * "refusal" and "max_tokens" are the model declining or its answer being cut off, which Paper+ words itself.
 */
export type AgentResult =
  | { ok: true; output: unknown }
  | { ok: false; failure: "agent" | "agent-start" | "timeout" | "refusal" | "max_tokens"; message: string };

export interface AgentsBridge {
  version: 1;
  agents: AgentInfo[];
  /** The agent's program on this computer: the configured path if it exists, else the usual places; null when absent. */
  find(id: AgentId, configuredPath: string): string | null;
  run(id: AgentId, path: string, request: AgentRequest): Promise<AgentResult>;
}

export type AgentsState = "connected" | "missing" | "outdated";

/** The bridge an add-on announced; "outdated" for another bridge version; null for anything else (ignored). */
export function readBridge(payload: unknown): AgentsBridge | "outdated" | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (typeof p.version !== "number") return null;
  if (p.version !== BRIDGE_VERSION) return "outdated";
  if (!Array.isArray(p.agents) || typeof p.find !== "function" || typeof p.run !== "function") return null;
  return payload as AgentsBridge;
}

/** Paper+'s side: whether Paper+ Agents is there, and its bridge. */
export class AgentsLink {
  state: AgentsState = "missing";
  bridge: AgentsBridge | null = null;

  constructor(
    events: Pick<Events, "on" | "trigger">,
    register: (ref: EventRef) => void,
    private readonly onChange: () => void,
  ) {
    register(
      events.on(EVENT_READY, (payload: unknown) => {
        const bridge = readBridge(payload);
        if (bridge === "outdated") this.set("outdated", null);
        else if (bridge) this.set("connected", bridge);
      }),
    );
    register(events.on(EVENT_GONE, () => this.set("missing", null)));
    events.trigger(EVENT_FIND);
  }

  private set(state: AgentsState, bridge: AgentsBridge | null): void {
    if (state === this.state && bridge === this.bridge) return;
    this.state = state;
    this.bridge = bridge;
    this.onChange();
  }
}
