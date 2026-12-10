import { describe, expect, test } from "vitest";
import { antigravityAgent } from "../src/ai/antigravity";
import type { PaperSummary } from "../src/ai/summary";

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

describe("antigravityAgent.job", () => {
  const job = antigravityAgent.job({ text: "Paper body", knownConcepts: [], model: "", dir: "/tmp/pp-1" });
  const after = (flag: string): string | undefined => job.args[job.args.indexOf(flag) + 1];

  test("print mode over stream-json, answering in the summary schema; the prompt comes on stdin, so --print= is empty and last", () => {
    expect(after("--input-format")).toBe("stream-json");
    expect(after("--output-format")).toBe("stream-json");
    expect(job.args.at(-1)).toBe("--print=");
    const schema = JSON.parse(after("--json-schema") ?? "{}") as { required: string[] };
    expect(schema.required).toContain("keywords");
  });

  test("slash commands off, terminal sandboxed, and a time limit of its own", () => {
    expect(job.args).toContain("--disable-slash-commands");
    expect(job.args).toContain("--sandbox");
    expect(after("--print-timeout")).toBe("600s");
    expect(job.args).not.toContain("--dangerously-skip-permissions");
  });

  test("stdin is one user event carrying the text prompt (agy takes text blocks only)", () => {
    expect(job.stdin.endsWith("\n")).toBe(true);
    const msg = JSON.parse(job.stdin) as { event: string; message: { content: string } };
    expect(msg.event).toBe("user");
    expect(msg.message.content).toContain("Summarize this paper");
    expect(msg.message.content).toContain("<paper>\nPaper body\n</paper>");
  });

  test("the model is passed only when one is set", () => {
    expect(job.args).not.toContain("--model");
    const withModel = antigravityAgent.job({ text: "t", knownConcepts: [], model: "gemini-4-neon-medium", dir: "/d" });
    expect(withModel.args[withModel.args.indexOf("--model") + 1]).toBe("gemini-4-neon-medium");
  });
});

describe("antigravityAgent.parse", () => {
  const init = line({ event: "init", conversation_id: "c-1", init: { cwd: "/tmp/pp-1" } });

  test("reads the structured output of a successful result, else JSON in its response", () => {
    expect(antigravityAgent.parse([init, line({ event: "result", result: { status: "SUCCESS", structured_output: SUMMARY, response: "" } })].join("\n"), "")).toEqual(SUMMARY);
    expect(antigravityAgent.parse(line({ event: "result", result: { status: "SUCCESS", response: `${JSON.stringify(SUMMARY)}\n` } }), "")).toEqual(SUMMARY);
  });

  test("an error result says what agy said; no result falls back to stderr", () => {
    const failed = line({ event: "result", result: { status: "ERROR", error: "quota exhausted", response: "" } });
    expect(() => antigravityAgent.parse(failed, "")).toThrow(expect.objectContaining({ reason: "agent", detail: "quota exhausted" }) as Error);
    expect(() => antigravityAgent.parse(init, "error: not signed in; run agy\n")).toThrow(expect.objectContaining({ reason: "agent", detail: "error: not signed in; run agy" }) as Error);
  });

  test("the saved conversation is deleted afterwards (agy can't run without saving one)", () => {
    expect(antigravityAgent.cleanup?.([init, line({ event: "result", result: { conversation_id: "c-1", status: "SUCCESS" } })].join("\n"))).toEqual([
      "conversations",
      "clean",
      "--yes",
      "c-1",
    ]);
    expect(antigravityAgent.cleanup?.("not json")).toBeNull();
  });
});
