import { expect, test } from "vitest";
import type { EventRef } from "obsidian";
import { AgentsLink, EVENT_FIND, EVENT_GONE, EVENT_READY, readBridge, type AgentsBridge } from "../src/ai/bridge";

function fakeBridge(): AgentsBridge {
  return {
    version: 1,
    agents: [{ id: "claude-code", name: "Claude Code", command: "claude", input: "pdf" }],
    find: () => "/usr/local/bin/claude",
    run: async () => ({ ok: true, output: {} }),
  };
}

/** Obsidian's workspace events, as far as the link uses them. */
class FakeEvents {
  private handlers: Array<{ name: string; cb: (...data: unknown[]) => unknown }> = [];
  on(name: string, cb: (...data: unknown[]) => unknown): EventRef {
    const ref = { name, cb };
    this.handlers.push(ref);
    return ref as unknown as EventRef;
  }
  trigger(name: string, ...data: unknown[]): void {
    for (const h of this.handlers.filter((x) => x.name === name)) h.cb(...data);
  }
}

test("readBridge: a v1 bridge, another version is outdated, junk is ignored", () => {
  const b = fakeBridge();
  expect(readBridge(b)).toBe(b);
  expect(readBridge({ ...b, version: 2 })).toBe("outdated");
  for (const junk of [null, 1, "x", {}, { version: 1 }, { version: 1, agents: [], find: 1, run: 1 }, { version: "1", agents: [], find: () => null, run: () => null }]) {
    expect(readBridge(junk)).toBeNull();
  }
});

test("AgentsLink: connects in either load order", () => {
  // Paper+ Agents loaded first: it answers Paper+'s question with its bridge.
  const early = new FakeEvents();
  const b1 = fakeBridge();
  early.on(EVENT_FIND, () => early.trigger(EVENT_READY, b1));
  const refs: EventRef[] = [];
  const link1 = new AgentsLink(early, (r) => refs.push(r), () => undefined);
  expect(link1.state).toBe("connected");
  expect(link1.bridge).toBe(b1);
  expect(refs).toHaveLength(2); // ready and gone, registered so they're removed when Paper+ unloads

  // Paper+ loaded first: the add-on announces itself when it loads.
  const late = new FakeEvents();
  let changes = 0;
  const link2 = new AgentsLink(late, () => undefined, () => changes++);
  expect(link2.state).toBe("missing");
  const b2 = fakeBridge();
  late.trigger(EVENT_READY, b2);
  expect([link2.state, link2.bridge, changes]).toEqual(["connected", b2, 1]);
});

test("AgentsLink: gone, outdated and junk", () => {
  const events = new FakeEvents();
  let changes = 0;
  const link = new AgentsLink(events, () => undefined, () => changes++);
  events.trigger(EVENT_READY, fakeBridge());
  events.trigger(EVENT_GONE);
  expect([link.state, link.bridge]).toEqual(["missing", null]);
  events.trigger(EVENT_READY, { ...fakeBridge(), version: 2 });
  expect([link.state, link.bridge]).toEqual(["outdated", null]);
  events.trigger(EVENT_READY, "junk");
  expect(link.state).toBe("outdated");
  expect(changes).toBe(3);
});
