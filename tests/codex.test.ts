import { describe, expect, test } from "vitest";
import { codexAgent } from "../src/ai/codex";
import { SummaryError, type PaperSummary } from "../src/ai/summary";

const SUMMARY: PaperSummary = {
  one_line: "x",
  summary: "s",
  problem: "p",
  method: "m",
  results: "r",
  limitations: "l",
  keywords: ["Transformer"],
};
const line = (o: unknown): string => JSON.stringify(o);

describe("codexAgent.job", () => {
  const job = codexAgent.job({ text: "Paper body", knownConcepts: ["Mixture of Experts"], model: "", dir: "/tmp/pp-1" });
  const after = (flag: string): string | undefined => job.args[job.args.indexOf(flag) + 1];

  test("one non-interactive exec with JSON events, reading the prompt from stdin, answering in the summary schema", () => {
    expect(job.args[0]).toBe("exec");
    expect(job.args).toContain("--json");
    expect(job.args.at(-1)).toBe("-");
    expect(after("--output-schema")).toBe("/tmp/pp-1/schema.json");
    const schema = JSON.parse(job.files?.["schema.json"] ?? "{}") as { required: string[]; additionalProperties: boolean };
    expect(schema.required).toEqual(["one_line", "summary", "problem", "method", "results", "limitations", "keywords"]);
    expect(schema.additionalProperties).toBe(false);
    expect(job.stdin).toContain("Summarize this paper");
    expect(job.stdin).toContain("<paper>\nPaper body\n</paper>");
  });

  test("runs in the empty run folder, read-only, without saving the session, the user's config (MCP servers) or rules", () => {
    expect(after("--sandbox")).toBe("read-only");
    expect(after("-C")).toBe("/tmp/pp-1");
    for (const flag of ["--skip-git-repo-check", "--ephemeral", "--ignore-user-config", "--ignore-rules"]) expect(job.args).toContain(flag);
    expect(job.args).not.toContain("--dangerously-bypass-approvals-and-sandbox");
  });

  test("its shell, browser, computer-use, apps and plugin tools are switched off, and web search", () => {
    const disabled = job.args.flatMap((a, i) => (job.args[i - 1] === "--disable" ? [a] : []));
    for (const feature of ["shell_tool", "unified_exec", "browser_use", "computer_use", "apps", "plugins"]) expect(disabled).toContain(feature);
    expect(after("-c")).toBe("web_search=disabled");
  });

  test("the model is passed only when one is set", () => {
    expect(job.args).not.toContain("-m");
    const withModel = codexAgent.job({ text: "t", knownConcepts: [], model: "gpt-6", dir: "/d" });
    expect(withModel.args[withModel.args.indexOf("-m") + 1]).toBe("gpt-6");
  });
});

describe("codexAgent.parse", () => {
  const started = line({ type: "thread.started", thread_id: "t1" });

  test("reads the last agent message as the summary", () => {
    const out = [started, line({ type: "turn.started" }), line({ type: "item.completed", item: { id: "item_0", type: "agent_message", text: JSON.stringify(SUMMARY) } }), line({ type: "turn.completed", usage: {} })].join("\n");
    expect(codexAgent.parse(out, "")).toEqual(SUMMARY);
  });

  test("a failed turn or an error event says what Codex said", () => {
    const failed = [started, line({ type: "turn.failed", error: { message: "You've hit your usage limit." } })].join("\n");
    expect(() => codexAgent.parse(failed, "")).toThrow(expect.objectContaining({ reason: "agent", detail: "You've hit your usage limit." }) as Error);
    const errored = [started, line({ type: "error", message: "stream disconnected" })].join("\n");
    expect(() => codexAgent.parse(errored, "")).toThrow(expect.objectContaining({ reason: "agent", detail: "stream disconnected" }) as Error);
  });

  test("no answer at all: the last line Codex wrote to stderr explains why", () => {
    expect(() => codexAgent.parse("", "Reading prompt from stdin...\nError: Not logged in. Run codex login.\n")).toThrow(
      expect.objectContaining({ reason: "agent", detail: "Error: Not logged in. Run codex login." }) as Error,
    );
  });

  test("an answer that isn't the schema's JSON is unparsable", () => {
    const out = line({ type: "item.completed", item: { type: "agent_message", text: "Here is a summary: ..." } });
    expect(() => codexAgent.parse(out, "")).toThrow(SummaryError);
    expect(() => codexAgent.parse(out, "")).toThrow(expect.objectContaining({ reason: "unparsable" }) as Error);
  });
});
