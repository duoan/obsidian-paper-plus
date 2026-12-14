import { expect, test } from "vitest";
import { SUMMARY_BACKENDS } from "../src/ai/agentIds";
import { agentsNoticeDue } from "../src/ai/route";

test("the one-time notice about Paper+ Agents: desktop, add-on not connected, a route that may have used an agent, not shown yet", () => {
  for (const setting of SUMMARY_BACKENDS) {
    for (const agents of ["connected", "missing", "outdated"] as const) {
      for (const mobile of [false, true]) {
        for (const shown of [false, true]) {
          const due = !mobile && agents !== "connected" && setting !== "api" && !shown;
          expect(agentsNoticeDue({ mobile, agents, setting, shown }), JSON.stringify({ setting, agents, mobile, shown })).toBe(due);
        }
      }
    }
  }
  expect(agentsNoticeDue({ mobile: false, agents: "missing", setting: "auto", shown: false })).toBe(true);
  expect(agentsNoticeDue({ mobile: false, agents: "missing", setting: "claude-code", shown: false })).toBe(true);
});
