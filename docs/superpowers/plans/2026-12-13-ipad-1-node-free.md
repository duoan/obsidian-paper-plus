# Paper+ on iPad, part 1: a Node-free Paper+ for the first iPad check — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Paper+ build with no Node in it, which fills in JS built-ins older iPads lack and reaches local agents only through the Paper+ Agents bridge. It is deployed to the test vault so the user can open a PDF on their iPad before anything public happens (design §5 step 1).

**Architecture:**
- **Built-ins.** A self-contained `installBuiltins(g)` runs before pdf.js evaluates. Its source text is also prepended to the worker script.
- **Agent route.** Paper+ keeps the summary request, the route choice and checking the answer. It talks to the add-on through workspace events. Every file that runs a program is deleted here; Part 2 restores it into the add-on from git history at f6265ed.
- **Build.** The build defines `process.getBuiltinModule` away and fails if `main.js` still loads a Node or Electron module.

**Tech Stack:** TypeScript, esbuild, vitest (node environment, `node:vm` for fresh globals), Obsidian 1.15 API.

**Spec:** `docs/superpowers/specs/2026-12-13-ipad-design.md`

**Part 2 (written after the device check):** touch work (long-press preview, touch-callout, rechecking ink, pinch and selection), the Paper+ Agents repository, the checklist, the README, and the release.

## Global Constraints

- `manifest.json` in the repository keeps `isDesktopOnly: true`. Only the deployed test copy says `false` (Task 5).
- No Node or Electron module may be loaded by `main.js`. Only public Obsidian API.
- Event names are exactly `paper-plus-agents:ready`, `paper-plus-agents:gone` and `paper-plus:find-agents`. The bridge version is `1`.
- Saved setting values are unchanged: `summaryBackend` ∈ `auto | claude-code | codex | antigravity | api`. `agentPaths` and `agentModels` stay in Paper+'s data.
- **On desktop, a saved agent is never silently swapped for the API key.** On mobile it falls back to the key, and the notice names the agent that isn't available.
- **Working rules.**
  - Test only in PaperPlusTest (`vault=PaperPlusTest`).
  - Make one commit per task. Messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - UI text is in English, sentence case, in `src/strings.ts`.

## Review Focus

1. **The add-on loads before Paper+, or after it.** Both orders connect. → Task 2 test `AgentsLink: connects in either load order`.
2. **The add-on is disabled while Paper+ runs.** The state becomes missing, and a saved agent reports the add-on. → Task 2 tests for `gone` and for the route table.
3. **A saved agent synced to the iPad** uses the API key with a named fallback, not an error. → Task 2 route test, mobile rows.
4. **An add-on with another bridge version** gives "outdated", not a crash. → Task 2 test `readBridge`.
5. **A pdf.js or SDK update brings Node code back.** The production build fails. → Task 4 test plus the build check.

---

### Task 1: Fill in missing JS built-ins, in the page and the worker

**Files:**
- Create: `src/reader/builtins.ts`
- Modify: `src/reader/pdfjsBundle.ts`, `src/reader/pdfjs.ts`, `src/reader/viewHelpers.ts` (comment only)
- Test: `tests/builtins.test.ts`

**Interfaces:**
- Produces:
  - `installBuiltins(g: typeof globalThis): string[]`: the names it installed.
  - `BUILTINS_SOURCE: string`: `` `(${installBuiltins.toString()})(globalThis);\n` ``.

**Rules for `installBuiltins`:**
- It must be self-contained, with no reference to anything outside its own body, because its source text runs in the worker.
- It installs each built-in only when `typeof` is not `"function"`, as a non-enumerable, writable, configurable property, like a native one. The built-ins:
  - `Map.prototype.getOrInsert(key, value)` and `getOrInsertComputed(key, callbackfn)`. Throws `TypeError` if `callbackfn` isn't callable. The callback gets the key, and its result is stored after it runs.
  - `Promise.withResolvers()` and `Promise.try(fn, ...args)`.
  - `RegExp.escape(string)`. Throws `TypeError` for a non-string.
- `RegExp.escape` follows ES2025:
  - a leading ASCII letter or digit becomes `\xHH`;
  - SyntaxCharacter `^$\.*+?()[]{}|` and `/` become `\` + c;
  - `\t \n \v \f \r` become `\t` and so on;
  - `,-=<>#&!%:;@~'` + backtick + `"`, white space, line terminators and lone surrogates become `\xHH` when ≤ 0xFF, else `\uHHHH` per code unit;
  - hex is lowercase.

- [ ] **Step 1: Write the failing tests.** Each test runs in `vm.createContext()` after deleting the built-ins from that context.

```ts
test("installs each missing built-in, and only those", () => {
  const g = freshGlobals(); // vm context with Map.prototype.getOrInsert(Computed), Promise.try/withResolvers, RegExp.escape deleted
  expect(installBuiltins(g).sort()).toEqual(["Map.prototype.getOrInsert", "Map.prototype.getOrInsertComputed", "Promise.try", "Promise.withResolvers", "RegExp.escape"]);
  expect(installBuiltins(g)).toEqual([]); // second run: nothing missing
  const native = vm.runInContext("Promise.try", nativeGlobals()); // context where it exists
  expect(installBuiltins(nativeGlobals())).not.toContain("Promise.try"); // existing ones untouched
});
test("getOrInsert / getOrInsertComputed", () => {
  // m = new g.Map([["a", 1]]): m.getOrInsert("a", 2) === 1; m.getOrInsert("b", 2) === 2 and m.get("b") === 2;
  // m.getOrInsertComputed("c", (k) => k + "!") === "c!", the callback gets "c" and isn't called again for "c";
  // m.getOrInsertComputed("d", 5) throws TypeError
});
test("Promise.try and withResolvers", async () => {
  // await g.Promise.try((a, b) => a + b, 1, 2) === 3; a throwing fn gives a rejected promise, not a throw;
  // const { promise, resolve } = g.Promise.withResolvers(); resolve(7); await promise === 7
});
test("RegExp.escape matches the native one", () => {
  const cases = ["foo", "a.b", "1,2", " ", "\n", " ", "é", "^$\\.*+?()[]{}|/", "-=<>#&!%:;@~'`\"", "\ud800x", "😀", ""];
  for (const s of cases) expect(polyfilled.RegExp.escape(s)).toBe(RegExp.escape(s)); // Node 24 has the native one
  expect(() => polyfilled.RegExp.escape(1)).toThrow(TypeError);
});
test("BUILTINS_SOURCE installs them in a fresh global (the worker)", () => {
  const g = freshGlobals(); vm.runInContext(BUILTINS_SOURCE, g);
  expect(vm.runInContext("typeof Map.prototype.getOrInsertComputed", g)).toBe("function");
});
```

- [ ] **Step 2:** Run `npx vitest run tests/builtins.test.ts`. Expected: FAIL, because the module doesn't exist.
- [ ] **Step 3: Implement.** `src/reader/builtins.ts`, as above.
  - `pdfjsBundle.ts` imports a side-effect module `./builtinsInstalled` **first**, before `./pdfjsGlobalsTaken`. That module calls `installBuiltins(globalThis)` and logs nothing.
  - `pdfjs.ts` builds the worker Blob from `[BUILTINS_SOURCE, workerSrc]`.
  - The `REQUIRED` comment in viewHelpers notes that these five are now filled in, so the check only catches what's left.
- [ ] **Step 4:** Run `npx vitest run`, then `npm run build`. Expected: all pass. `grep -c 'getOrInsertComputed' main.js` is unchanged or higher.
- [ ] **Step 5: Commit** `feat: fill in JS built-ins pdf.js needs on older iPads`.

### Task 2: The agents bridge, route choice and agent run (pure parts)

**Files:**
- Create: `src/ai/agentIds.ts`, `src/ai/bridge.ts`, `src/ai/route.ts`, `src/ai/agentRun.ts`
- Modify: `src/ai/summary.ts`
- Test: `tests/bridge.test.ts`, `tests/route.test.ts`, `tests/agentRun.test.ts`

**Interfaces:**
- **`agentIds.ts`.** Moved from `agent.ts`: `AgentId`, `AGENT_IDS`, `SummaryBackendSetting`, `SUMMARY_BACKENDS`. New: `AGENT_LABELS: Record<AgentId, { name: string; command: string }>`, with `Claude Code/claude`, `Codex/codex`, `Antigravity/agy`.
- **`bridge.ts`.**
  ```ts
  export const BRIDGE_VERSION = 1, EVENT_READY = "paper-plus-agents:ready", EVENT_GONE = "paper-plus-agents:gone", EVENT_FIND = "paper-plus:find-agents";
  export interface AgentInfo { id: AgentId; name: string; command: string; input: "pdf" | "text" }
  export interface AgentRequest { model: string; system: string; prompt: string; pdfBase64?: string; schema: Record<string, unknown> }
  export type AgentResult = { ok: true; output: unknown } | { ok: false; failure: "agent" | "agent-start" | "timeout"; message: string };
  export interface AgentsBridge { version: 1; agents: AgentInfo[]; find(id: AgentId, configuredPath: string): string | null; run(id: AgentId, path: string, request: AgentRequest): Promise<AgentResult> }
  export type AgentsState = "connected" | "missing" | "outdated";
  export function readBridge(payload: unknown): AgentsBridge | "outdated" | null;
  export class AgentsLink {
    state: AgentsState; bridge: AgentsBridge | null;
    constructor(events: Pick<Events, "on" | "trigger">, register: (ref: EventRef) => void, onChange: () => void); // listens, then triggers EVENT_FIND once
  }
  ```
  `readBridge` returns:
  - the bridge, for an object with `version === 1`, an `agents` array, and `find` and `run` functions;
  - `"outdated"`, for any other numeric `version`;
  - otherwise `null`, which is ignored.
- **`route.ts`.**
  ```ts
  export type SummaryBackend =
    | { kind: "agent"; agent: AgentId; path: string }
    | { kind: "api"; instead?: AgentId }
    | { kind: "missing"; what: "key" | "either" | "outdated" | AgentId }
    | { kind: "missing"; what: "add-on"; agent: AgentId | null };
  export function chooseSummaryBackend(setting: SummaryBackendSetting, env: { agents: AgentsState; found: Partial<Record<AgentId, string>>; apiKey: boolean; mobile: boolean }): SummaryBackend;
  ```
- **`agentRun.ts`.** `summarizeWithAgent(bridge: AgentsBridge, agent: AgentInfo, path: string, paper: { pdf: ArrayBuffer; pages?: number; text: () => Promise<string> }, opts: { model: string; knownConcepts: string[] }): Promise<PaperSummary>`.
- **`summary.ts`.** Export:
  - `summaryInstruction(knownConcepts)`, which is today's private `instruction`;
  - `SUMMARY_SYSTEM_PROMPT`, moved from `claudeCode.ts` verbatim;
  - `parseSummaryOutput(output: unknown): PaperSummary`, which throws `SummaryError("unparsable")`.

- [ ] **Step 1: Write the failing tests.**

```ts
// bridge.test.ts
test("readBridge: a v1 bridge, another version is outdated, junk is ignored", () => {
  expect(readBridge(fakeBridge())).toBe(/* same object */);
  expect(readBridge({ ...fakeBridge(), version: 2 })).toBe("outdated");
  for (const junk of [null, 1, {}, { version: 1 }, { version: 1, agents: [], find: 1, run: 1 }]) expect(readBridge(junk)).toBeNull();
});
test("AgentsLink: connects in either load order; gone and outdated update the state", () => {
  // events = new FakeEvents(); add-on first: events.trigger(EVENT_READY, b) before new AgentsLink(...) → link asks with EVENT_FIND; the fake add-on answers → state "connected", bridge === b
  // Paper+ first: new AgentsLink(...) then events.trigger(EVENT_READY, b) → "connected"; onChange called once per change
  // events.trigger(EVENT_GONE) → "missing", bridge null; EVENT_READY with version 2 → "outdated"
});
// route.test.ts — one row per case:
// api:                key → api; none → missing key (any agents state)
// agent X, mobile:    key → { api, instead: X }; none → missing key
// agent X, desktop:   connected+found → agent X; connected, not found → missing X; missing → missing add-on X; outdated → missing outdated
// auto, connected:    first found in AGENT_IDS order → agent; none found + key → api; none → missing either
// auto, mobile:       key → api; none → missing key
// auto, desktop, add-on missing: key → api; none → missing add-on null; outdated + no key → missing outdated
// agentRun.test.ts (a fake bridge records the request):
test("a PDF agent gets the PDF and the instructions; a text agent gets the text in the prompt; both get system and schema", ...);
test("a scanned PDF (no text) never reaches a text agent: SummaryError no-text", ...);
test("too large is refused before running", ...); // checkPdfLimits
test("failures map: timeout → timeout; agent → agent with its words; agent-start → agent-start with S.summaryAgentStart(name, path, message)", ...);
test("output is checked: a valid object is the summary; anything else is unparsable", ...);
```

- [ ] **Step 2:** Run `npx vitest run tests/bridge.test.ts tests/route.test.ts tests/agentRun.test.ts`. Expected: FAIL, because the modules are missing.
- [ ] **Step 3: Implement** the four modules and the `summary.ts` exports.
  - In `agentRun`, the request's `prompt` is `summaryInstruction(known)` for a PDF agent. For a text agent it is `textPrompt(text, known)`, and the agent gets no PDF.
  - `schema` is `summaryJsonSchema()`.
- [ ] **Step 4:** Run the same command. Expected: PASS. Then run `npx tsc --noEmit -skipLibCheck`. Expected: clean, since the old `agent.ts` still exists, untouched.
- [ ] **Step 5: Commit** `feat: the bridge Paper+ uses to reach Paper+ Agents`.

### Task 3: Paper+ reaches agents only through the bridge

**Files:**
- Modify: `src/main.ts`, `src/settingsTab.ts`, `src/settings.ts` (imports), `src/strings.ts`
- Delete: `src/ai/agent.ts`, `claudeCode.ts`, `codex.ts`, `antigravity.ts`, `process.ts`, `node.ts`, `registry.ts`, and their tests (`tests/agents.test.ts`, `claudeCode.test.ts`, `codex.test.ts`, `antigravity.test.ts`, `process.test.ts`). They're kept in git at f6265ed for Part 2. A test that still covers Paper+ code, such as `textPrompt` in `agents.test.ts`, moves to `tests/summary.test.ts`.
- Test: `tests/agentsNotice.test.ts`

**Interfaces:**
- Consumes: everything Task 2 produces.
- Produces:
  - `agentsNoticeDue(env: { mobile: boolean; agents: AgentsState; setting: SummaryBackendSetting; shown: boolean }): boolean`, in `src/ai/route.ts`. It is true only on desktop, when the add-on isn't connected, the setting isn't `api`, and the notice hasn't been shown.
  - `plugin.agents: AgentsLink`;
  - `plugin.findAgent(id: AgentId): string | null` (through the bridge, else null).

- [ ] **Step 1: Write the failing test.** Run `agentsNoticeDue` over every combination: mobile never; connected never; `api` never; shown never; otherwise `auto` and each agent are due. Then `npx vitest run tests/agentsNotice.test.ts`. Expected: FAIL.
- [ ] **Step 2: Implement.**
  - **`main.ts`.**
    - Drop `node`, `loadNodeModules`, `findAgents` and the private `summarizeWithAgent`.
    - `this.agents = new AgentsLink(this.app.workspace, (r) => this.registerEvent(r), () => this.onAgentsChange())`. `onAgentsChange` calls the setting tab's `update()` and `refreshDomState()`, and re-renders the tab with `display()` if it's open.
    - Summaries:
      - `found` comes from `bridge.find` for each agent the bridge lists, using `settings.agentPaths`;
      - `mobile = !Platform.isDesktopApp`;
      - the agent's model is `claudeModel` for Claude Code, else `agentModels[id]`, as today.
      - The "Summarizing…" label for `{ api, instead }` names the fallback.
    - Each new `missing` case gets its notice.
    - One-time notice: 2000 ms after layout ready, if `agentsNoticeDue(...)`, show it and save `paper-plus-agents-notice-shown` with `app.saveLocalStorage`.
  - **Strings** (exact):
    - `summaryNeedsAddOn(name)`: "${name} summaries now come from the Paper+ Agents plugin (desktop). Install it from Community plugins, or switch AI summary to the Claude API key."
    - `summaryNeedsKeyOrAddOn`: "Add your Claude API key in Paper+ settings (AI summary), or install the Paper+ Agents plugin (desktop) to summarize with Claude Code, Codex or Antigravity."
    - `summaryAddOnOutdated`: "Paper+ and Paper+ Agents don't match. Update both in Community plugins."
    - `viaApiInstead(name)`: "the Claude API (${name} isn't available on this device)"
    - `settingAgentsAddOn`: "To summarize with Claude Code, Codex or Antigravity, install the Paper+ Agents plugin (desktop)."
    - `agentsMoved`: "Paper+ no longer runs Claude Code, Codex or Antigravity itself. To keep summarizing with them, install the Paper+ Agents plugin (desktop) from Community plugins. Without it, AI summaries use your Claude API key, which is billed per call."
  - **Settings tab.**
    - The route dropdown shows agents only while connected, plus the saved agent if one is saved, so the value still shows.
    - On desktop when not connected, an info row "Local agents" with `settingAgentsAddOn` appears.
    - Agent path and model rows are visible only while connected, on top of today's conditions.
    - Path descriptions use `plugin.findAgent`.
- [ ] **Step 3:** Run `npx tsc --noEmit -skipLibCheck && npx eslint . && npx vitest run`. Expected: all pass. Then `grep -rn "process\." src`. Expected: only `process.env.NODE_ENV`.
- [ ] **Step 4: Check in Obsidian** (`npm run deploy`, `plugin:reload id=paper-plus`).
  - The settings tab shows the info row and no agent rows.
  - With `summaryBackend = "claude-code"`, Generate summary gives `summaryNeedsAddOn("Claude Code")` and calls nothing.
  - A fake bridge triggered with `app.workspace.trigger("paper-plus-agents:ready", fake)` from `eval`:
    - the agent rows appear;
    - `paper-plus-agents:gone` hides them;
    - with the fake bridge, a summary of a sample paper reaches `fake.run` with the expected request. The fake returns a canned valid summary, so no paid call is made.
  - Restore `summaryBackend` afterwards.
  - `dev:errors` shows nothing new.
- [ ] **Step 5: Commit** `feat: Paper+ reaches local agents only through Paper+ Agents`.

### Task 4: No Node in the bundle

**Files:**
- Create: `scripts/nodeFree.ts`
- Modify: `esbuild.config.mjs`
- Test: `tests/nodeFree.test.ts`

**Interfaces:**
- Produces: `nodeModuleUses(code: string, builtins: readonly string[]): string[]`. It returns short snippets of each forbidden use, for the build's error message.

**What counts as a use:**
- `getBuiltinModule(`;
- `require(` or `import(` with a string literal that names a builtin, a `node:`-prefixed builtin, or `electron`;
- `from "node:`.

What doesn't count: a module name in any other string, such as the Anthropic SDK's throwing stubs (`Yi("child_process")`).

- [ ] **Step 1: Write the failing test.**

```ts
const b = ["fs", "fs/promises", "child_process", "os", "path", "module", "stream", "url"];
for (const bad of ['process.getBuiltinModule("fs")', 'require("child_process")', "require('node:fs')", 'import("os")', 'require("electron")', 'import x from "node:path"'])
  expect(nodeModuleUses(bad, b)).toHaveLength(1);
for (const ok of ['require("obsidian")', 'Yi("child_process")', 'const s = "fs/promises"', 'import("./worker.mjs")'])
  expect(nodeModuleUses(ok, b)).toEqual([]);
```

- [ ] **Step 2:** Run `npx vitest run tests/nodeFree.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In `esbuild.config.mjs`:
    - add `"process.getBuiltinModule": "undefined"` to `define`;
    - remove `nodeImportPlugin`, since nothing imports Node now;
    - in the production branch, after the rebuild, read `main.js`, and if `nodeModuleUses(code, builtinModules)` isn't empty, throw with the snippets.
  - The development build runs the same check and warns instead of throwing.
- [ ] **Step 4:** Run `npx vitest run && npm run build`. Expected: PASS, and the build succeeds. Then `grep -c "getBuiltinModule" main.js` → 0, and `grep -c 'require("child_process")' main.js` → 0.
  - To check that the build check bites: temporarily add `void import("fs")` to `main.ts`. The production build must fail and name it. Then remove it.
- [ ] **Step 5: Commit** `build: no Node in the bundle, checked on every build`.

### Task 5: The iPad test build

**Files:**
- Modify: `src/reader/PaperView.ts`, `scripts/deploy.mjs`, `package.json`

**Changes:**
- `maxCanvasPixels: Platform.isMobile ? 8_388_608 : 16_777_216`, as before 3d41180.
- `node scripts/deploy.mjs --mobile` writes the deployed `manifest.json` with `isDesktopOnly: false`, and copies everything else as today.
- New script `"deploy:mobile": "npm run build && node scripts/deploy.mjs --mobile"`.

- [ ] **Step 1:** Implement the three changes. Run `npm run deploy:mobile`. Expected: the deployed manifest has `"isDesktopOnly": false`, and the repository's manifest still has `true` (`git diff manifest.json` is empty).
- [ ] **Step 2: Check on the Mac in mobile emulation.**
  - Run `app.emulateMobile(true)` in the test vault.
  - Paper+ loads, a PDF from `Papers/pdf` renders, and the settings tab has no agent rows and no info row.
  - `missingPdfjsFeatures(window)` is `[]`, and `dev:errors` shows nothing new.
  - Then run `app.emulateMobile(false)`.
- [ ] **Step 3:** Run `npx tsc --noEmit -skipLibCheck && npx eslint . && npx vitest run`. Expected: pass.
- [ ] **Step 4: Commit** `chore: an iPad test build for the test vault`, then push main.

### Task 6: First iPad check (the user)

- [ ] Hand the user a short check:
  1. Wait for iCloud to bring the new `main.js` to the iPad.
  2. Open the PaperPlusTest vault in Obsidian, and make sure Paper+ is on in Community plugins.
  3. Open a PDF in `Papers/pdf`.
  4. Report whether it renders, or shows "can't run the reader here" with a list.
  5. Report the iPadOS version (Settings → General → About).
- [ ] Stop until the user reports. If the reader doesn't run, bring the result back before Part 2.
