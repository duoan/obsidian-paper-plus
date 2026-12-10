import type { ProcessResult } from "./process";
import { checkPdfLimits, SummaryError, toBase64, type PaperSummary } from "./summary";

/** Local agents that can write a summary with the account they are signed in to. */
export type AgentId = "claude-code" | "codex" | "antigravity";
export const AGENT_IDS: readonly AgentId[] = ["claude-code", "codex", "antigravity"];

/** How summaries reach a model: "auto" uses the first installed agent, else the Claude API key. */
export type SummaryBackendSetting = "auto" | AgentId | "api";
export const SUMMARY_BACKENDS: readonly SummaryBackendSetting[] = ["auto", ...AGENT_IDS, "api"];

export type SummaryBackend = { kind: "agent"; agent: AgentId; path: string } | { kind: "api" } | { kind: "missing"; what: AgentId | "key" | "either" };

/** Long PDFs can take a few minutes; past this the run is stopped. */
export const AGENT_TIMEOUT_MS = 630_000;

export interface AgentJobInput {
  /** The PDF, for agents that read PDFs. */
  pdfBase64?: string;
  /** The paper's extracted text, for agents that read text. */
  text?: string;
  knownConcepts: string[];
  /** Empty for the agent's own default. */
  model: string;
  /** The run's own empty folder: the agent's working directory and where `files` are written. */
  dir: string;
}

export interface AgentJob {
  args: string[];
  stdin: string;
  files?: Record<string, string>;
}

/** One agent: where to find it, how to ask it for a summary, and how to read its answer. */
export interface AgentSpec {
  id: AgentId;
  name: string;
  /** The command a user would type, for "not found" hints. */
  command: string;
  /** Claude reads the PDF itself; the others get its text. */
  input: "pdf" | "text";
  candidates(home: string, platform: string): string[];
  job(input: AgentJobInput): AgentJob;
  /** The summary, or a SummaryError: "agent" with the agent's own words when it reports a failure. */
  parse(stdout: string, stderr: string): PaperSummary;
  /** Arguments for a second run that removes what the agent saved of this one, if it can't run without saving. */
  cleanup?(stdout: string): string[] | null;
}

/** Runs the agent in its run folder, writing `files` there first. */
export interface AgentHost {
  dir: string;
  run(args: string[], stdin: string, files: Record<string, string>): Promise<ProcessResult>;
}

/** The usual install places for a command on macOS and Linux, the user's ~/.local/bin first. */
export function unixCandidates(home: string, command: string): string[] {
  return [`${home}/.local/bin/${command}`, `/opt/homebrew/bin/${command}`, `/usr/local/bin/${command}`, `/usr/bin/${command}`];
}

/** Where an agent is: the path set in settings (with ~ expanded) if it exists, else the first usual place that does. */
export function findAgent(spec: AgentSpec, configured: string, home: string, exists: (path: string) => boolean, platform: string): string | null {
  const set = configured.trim();
  if (set) {
    const path = set === "~" ? home : set.startsWith("~/") ? `${home}${set.slice(1)}` : set;
    return exists(path) ? path : null;
  }
  return spec.candidates(home, platform).find(exists) ?? null;
}

/**
 * The agent's environment. Obsidian started from the Dock has a bare PATH, and npm-installed agents need node,
 * so PATH leads with the program's own folder and the usual bin folders. Markers of a running Claude Code
 * session are dropped so a run isn't treated as nested.
 */
export function agentEnv(env: Record<string, string | undefined>, bin: string, platform: string): Record<string, string | undefined> {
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
 * Mac, since settings sync. A chosen agent that isn't installed is reported, not silently swapped for another.
 */
export function chooseSummaryBackend(
  setting: SummaryBackendSetting,
  env: { desktop: boolean; found: Partial<Record<AgentId, string>>; apiKey: boolean },
): SummaryBackend {
  if (setting === "api" || !env.desktop) return env.apiKey ? { kind: "api" } : { kind: "missing", what: "key" };
  if (setting !== "auto") {
    const path = env.found[setting];
    return path ? { kind: "agent", agent: setting, path } : { kind: "missing", what: setting };
  }
  for (const agent of AGENT_IDS) {
    const path = env.found[agent];
    if (path) return { kind: "agent", agent, path };
  }
  return env.apiKey ? { kind: "api" } : { kind: "missing", what: "either" };
}

/** Each line of a JSON-lines stream that parses to an object; other lines (warnings) are skipped. */
export function jsonLines(stdout: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const raw of stdout.split("\n")) {
    const value = parseJson(raw.trim());
    if (value && typeof value === "object" && !Array.isArray(value)) out.push(value as Record<string, unknown>);
  }
  return out;
}

export function parseJson(text: unknown): unknown {
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The last line a program wrote to stderr: usually why it stopped. */
export function lastLine(stderr: string): string | undefined {
  return stderr
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .pop();
}

/**
 * Summarize through a local agent: the PDF or its text (text agents can't read a scanned PDF), one run, its answer
 * checked like the API's. What the agent saved of the run is removed afterwards, whether or not it succeeded.
 */
export async function summarizeWithAgent(
  spec: AgentSpec,
  host: AgentHost,
  paper: { pdf: ArrayBuffer; pages?: number; text: () => Promise<string> },
  opts: { model: string; knownConcepts: string[] },
): Promise<PaperSummary> {
  checkPdfLimits(paper.pdf, paper.pages);
  let pdfBase64: string | undefined;
  let text: string | undefined;
  if (spec.input === "pdf") pdfBase64 = toBase64(paper.pdf);
  else {
    text = await paper.text();
    if (!text.replace(/--- Page \d+ ---/g, "").trim()) throw new SummaryError("no-text");
  }
  const job = spec.job({ ...(pdfBase64 ? { pdfBase64 } : {}), ...(text !== undefined ? { text } : {}), knownConcepts: opts.knownConcepts, model: opts.model, dir: host.dir });
  const result = await host.run(job.args, job.stdin, job.files ?? {});
  try {
    if (result.timedOut) throw new SummaryError("timeout");
    return spec.parse(result.stdout, result.stderr);
  } finally {
    const after = spec.cleanup?.(result.stdout);
    if (after) await host.run(after, "", {}).catch(() => undefined);
  }
}
