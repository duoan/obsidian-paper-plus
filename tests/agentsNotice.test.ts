import { expect, test } from "vitest";
import { SUMMARY_BACKENDS } from "../src/ai/agentIds";
import { agentsHint, agentsNoticeDue } from "../src/ai/route";
import { S } from "../src/strings";

test("the one-time notice about Paper+ Agents: desktop, no add-on at all, a route that may have used an agent, not shown yet", () => {
  const due = SUMMARY_BACKENDS.flatMap((setting) =>
    (["connected", "missing", "outdated"] as const).flatMap((agents) =>
      [false, true].flatMap((mobile) =>
        [false, true].filter((shown) => agentsNoticeDue({ mobile, agents, setting, shown })).map((shown) => `${setting} ${agents} ${mobile} ${shown}`),
      ),
    ),
  );
  expect(due).toEqual(["auto missing false false", "claude-code missing false false", "codex missing false false", "antigravity missing false false"]);
});

test("the settings hint about Paper+ Agents: install it, or update both when they don't match; none when connected or on mobile", () => {
  expect(agentsHint({ mobile: false, agents: "missing" })).toBe(S.settingAgentsAddOn);
  expect(agentsHint({ mobile: false, agents: "outdated" })).toBe(S.summaryAddOnOutdated);
  expect(agentsHint({ mobile: false, agents: "connected" })).toBeNull();
  for (const agents of ["connected", "missing", "outdated"] as const) expect(agentsHint({ mobile: true, agents })).toBeNull();
});
