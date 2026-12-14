import { describe, expect, test } from "vitest";
import { chooseSummaryBackend } from "../src/ai/route";
import type { AgentsState } from "../src/ai/bridge";

const found = { codex: "/bin/codex", antigravity: "/bin/agy" };
const env = (agents: AgentsState, apiKey: boolean, mobile: boolean, f: Record<string, string> = found) => ({ agents, found: f, apiKey, mobile });

describe("chooseSummaryBackend", () => {
  test("api: the key when there is one, whatever the agents", () => {
    for (const agents of ["connected", "missing", "outdated"] as const) {
      expect(chooseSummaryBackend("api", env(agents, true, false))).toEqual({ kind: "api" });
      expect(chooseSummaryBackend("api", env(agents, false, false))).toEqual({ kind: "missing", what: "key" });
    }
  });
  test("a saved agent on a phone or tablet falls back to the key, naming the agent", () => {
    expect(chooseSummaryBackend("claude-code", env("missing", true, true))).toEqual({ kind: "api", instead: "claude-code" });
    expect(chooseSummaryBackend("claude-code", env("missing", false, true))).toEqual({ kind: "missing", what: "key" });
  });
  test("a saved agent on desktop: used when the add-on finds it, never swapped for the key", () => {
    expect(chooseSummaryBackend("codex", env("connected", true, false))).toEqual({ kind: "agent", agent: "codex", path: "/bin/codex" });
    expect(chooseSummaryBackend("claude-code", env("connected", true, false))).toEqual({ kind: "missing", what: "claude-code" });
    expect(chooseSummaryBackend("claude-code", env("missing", true, false))).toEqual({ kind: "missing", what: "add-on", agent: "claude-code" });
    expect(chooseSummaryBackend("claude-code", env("outdated", true, false))).toEqual({ kind: "missing", what: "outdated" });
  });
  test("auto with the add-on: the first agent found, in order, else the key", () => {
    expect(chooseSummaryBackend("auto", env("connected", true, false))).toEqual({ kind: "agent", agent: "codex", path: "/bin/codex" });
    expect(chooseSummaryBackend("auto", env("connected", true, false, { "claude-code": "/c", codex: "/x" }))).toEqual({ kind: "agent", agent: "claude-code", path: "/c" });
    expect(chooseSummaryBackend("auto", env("connected", true, false, {}))).toEqual({ kind: "api" });
    expect(chooseSummaryBackend("auto", env("connected", false, false, {}))).toEqual({ kind: "missing", what: "either" });
  });
  test("auto without the add-on: the key; without a key, what to add depends on the device", () => {
    expect(chooseSummaryBackend("auto", env("missing", true, true))).toEqual({ kind: "api" });
    expect(chooseSummaryBackend("auto", env("missing", false, true))).toEqual({ kind: "missing", what: "key" });
    expect(chooseSummaryBackend("auto", env("missing", true, false))).toEqual({ kind: "api" });
    expect(chooseSummaryBackend("auto", env("missing", false, false))).toEqual({ kind: "missing", what: "add-on", agent: null });
    expect(chooseSummaryBackend("auto", env("outdated", false, false))).toEqual({ kind: "missing", what: "outdated" });
  });
  test("auto with a Paper+ Agents that doesn't match, on desktop: reported, not swapped for the key (billed per call)", () => {
    expect(chooseSummaryBackend("auto", env("outdated", true, false))).toEqual({ kind: "missing", what: "outdated" });
    expect(chooseSummaryBackend("auto", env("outdated", true, true))).toEqual({ kind: "api" });
  });
});
