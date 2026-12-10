import type { AgentId, AgentSpec } from "./agent";
import { antigravityAgent } from "./antigravity";
import { claudeCodeAgent } from "./claudeCode";
import { codexAgent } from "./codex";

/** Every local agent Paper Plus can summarize with, in the order "auto" tries them. */
export const AGENTS: Record<AgentId, AgentSpec> = { "claude-code": claudeCodeAgent, codex: codexAgent, antigravity: antigravityAgent };
