# Paper+ on iPad, Part 2: touch, Paper+ Agents, docs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish iPad support in Paper+ (touch preview of links, a mobile-emulation recheck, README and checklist) and build the Paper+ Agents add-on locally, so the user can run the full checklist on the iPad and on the Mac with both plugins.

**Architecture:** Paper+ gets a small long-press module that the link preview uses on touch, and the bridge contract is frozen at v1 with refusal and cut-off answers as their own failures. Paper+ Agents is a new desktop-only plugin in its own local repository: the agent code removed from Paper+ in Part 1, adapted to take Paper+'s `AgentRequest` and return an `AgentResult`, run by an `AgentRunner` and announced over the workspace events.

**Tech Stack:** TypeScript, esbuild, vitest (node environment), eslint with eslint-plugin-obsidianmd, Obsidian plugin API 1.15.

**Spec:** `docs/superpowers/specs/2026-12-13-ipad-design.md`. Part 1 (`docs/superpowers/plans/2026-12-13-ipad-1-node-free.md`) is done on branch `ipad-1-node-free`; the user's iPad renders PDFs (2026-12-13).

## Global Constraints

- Paper+ must contain no Node use at all, not even behind a `Platform` check. The production build fails if `main.js` names a Node module (Part 1).
- The repository's `manifest.json` stays `isDesktopOnly: true` until the release commit. Only the deployed copy says `false` (`npm run deploy:mobile`).
- Public API only. `Events.on` and `Events.trigger` on `app.workspace` with the custom names `paper-plus-agents:ready`, `paper-plus-agents:gone`, `paper-plus:find-agents`; bridge `version: 1`.
- Paper+ Agents: id `paper-plus-agents`, name "Paper+ Agents", `isDesktopOnly: true`, future repository `duoan/obsidian-paper-plus-agents`. It has no settings tab and no commands. Agent paths and models stay in Paper+'s settings.
- Paper+ Agents is built in `/Users/duoan/Projects/obsidian-paper-plus-agents`, a local git repository. Creating the GitHub repository, tagging, releasing and submitting to the directory each need the user's OK and are not in this plan.
- Develop and test only in the test vault `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/PaperPlusTest`; every Obsidian CLI command carries `vault=PaperPlusTest`.
- A real agent run (Claude Code, Codex, Antigravity on the user's account) needs the user's OK. Checks here use a fake agent program.
- One commit per finished feature; commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Long press: 500 ms, cancelled by moving more than 10 CSS px (the spec leaves these to the builder).
- Paper+ Agents installs its dev dependencies with `npm install --offline` (the same packages Paper+ already uses, from npm's cache). If something isn't cached, stop and ask before downloading.

## Review Focus

1. **The finger lifts after a long press.** The browser fires `pointerout`/`pointerleave` on the link and on the preview. The preview must stay open until the next tap elsewhere. Pinned by `isHoverPointer` (Task 2) and by the emulation check (Task 3).
2. **The user taps the link soon after its long-press preview opened, to follow it.** Only the click produced by the long press itself is swallowed; a new tap follows the link. Pinned in Task 2 ("a new press clears the swallow").
3. **A Pencil with an ink tool on presses a link.** It draws, and no preview opens. A finger on the same link with the tool on previews it. Pinned by `pressPreviews` (Task 2).
4. **A pinch starts with one finger on a link.** No preview opens. Pinned in Task 2 ("a second pointer cancels").
5. **Paper+ Agents is turned off or updated mid-run.** The run settles, the agent's process is killed and the run folder is removed, so Paper+ doesn't sit on "Summarizing…". Pinned in Task 5 (`stopAll`).

---

### Task 1: Paper+ — bridge v1, final contract

**Files:**
- Modify: `src/ai/bridge.ts`, `src/ai/agentRun.ts`, `src/strings.ts`
- Test: `tests/agentRun.test.ts`

**Interfaces:**
- Produces: `AgentResult = { ok: true; output: unknown } | { ok: false; failure: "agent" | "agent-start" | "timeout" | "refusal" | "max_tokens"; message: string }`. Task 4 copies this type into the add-on.

- [ ] **Step 1: Write the failing tests** in `tests/agentRun.test.ts`, using the file's `bridge()` helper:

```ts
test("an agent's refusal and cut-off answer keep Paper+'s own messages", async () => {
  await expect(summarizeWithAgent(bridge({ ok: false, failure: "refusal", message: "" }), PDF_AGENT, "/c", paper(), opts)).rejects.toMatchObject({ reason: "refusal" });
  await expect(summarizeWithAgent(bridge({ ok: false, failure: "max_tokens", message: "" }), PDF_AGENT, "/c", paper(), opts)).rejects.toMatchObject({ reason: "max_tokens" });
});
```

- [ ] **Step 2: Run it and watch it fail.** Run: `npx vitest run tests/agentRun.test.ts`. Expected: a type error or a failure, because the reason is "agent".
- [ ] **Step 3: Implement.**
  - Widen `AgentResult` in `bridge.ts`; its doc comment names the two new kinds.
  - In `agentRun.ts`, map `refusal` and `max_tokens` to `new SummaryError(result.failure)`.
  - Delete `S.claudeCodeOnApiKey` from `strings.ts`. It is unused since Part 1; the add-on carries its own copy (Task 4).
- [ ] **Step 4: Run the tests.** Run: `npx vitest run tests/agentRun.test.ts && npm run typecheck && npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat: an agent's refusal or cut-off answer keeps Paper+'s message`

### Task 2: Paper+ — a long press previews links and citations

**Files:**
- Create: `src/citations/longPress.ts`
- Modify: `src/citations/preview.ts`, `src/styles/index.css`
- Test: `tests/longPress.test.ts`

**Interfaces:**
- Produces (in `longPress.ts`):
  - `LONG_PRESS_MS = 500`, `LONG_PRESS_SLOP_PX = 10`, `SWALLOW_CLICK_MS = 1000`.
  - `pressPreviews(pointerType: string, inkToolOn: boolean): boolean`.
  - `isHoverPointer(pointerType: string): boolean`.
  - `class LongPress<T>`:
    - `constructor(onPress: (target: T) => void)`; uses `window.setTimeout`, `window.clearTimeout` and `Date.now()`.
    - `down(pointerId: number, x: number, y: number, target: T): void`
    - `move(pointerId: number, x: number, y: number): void`
    - `up(pointerId: number): void`
    - `cancel(): void`
    - `swallowsClick(): boolean`
- Consumes: `view.ink?.tool` (`ActiveTool | null`, `src/ink/input.ts`).

- [ ] **Step 1: Write the failing tests** in `tests/longPress.test.ts` with `vi.useFakeTimers()`. `tests/setup.ts` makes `window` the global, so `window.setTimeout` is faked.
  - `"holding still for 500 ms previews"`: `down(1, 0, 0, "a")`, advance 499 → not called; advance 1 → `onPress` called once with `"a"`.
  - `"lifting before 500 ms is a tap"`: `down`, advance 300, `up(1)`, advance 500 → not called; `swallowsClick()` is `false`.
  - `"moving past 10 px is a scroll"`: `down(1, 0, 0)`, `move(1, 0, 11)`, advance 600 → not called. `move(1, 6, 8)` (10 px) still previews.
  - `"a second pointer cancels"`: `down(1, …)`, `down(2, …)`, advance 600 → not called.
  - `"the long press's own click is swallowed, once"`: after it fires, `up(1)`; `swallowsClick()` → `true`, then `false`.
  - `"the swallow expires"`: fires, `up`, advance `SWALLOW_CLICK_MS + 1` → `swallowsClick()` is `false`.
  - `"a new press clears the swallow"`: fires, `up`, `down(3, …)`, `up(3)` → `swallowsClick()` is `false`.
  - `"cancel stops a pending press"`: `down`, `cancel()`, advance 600 → not called.
  - `"pressPreviews"`:
    - `("touch", false)` and `("touch", true)` are `true`;
    - `("pen", false)` is `true`, `("pen", true)` is `false`;
    - `("mouse", false)` is `false`.
  - `"isHoverPointer"`: `"mouse"` is `true`; `"touch"` and `"pen"` are `false`.
- [ ] **Step 2: Run them and watch them fail.** Run: `npx vitest run tests/longPress.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `longPress.ts`.** `up` records when the press ended. `swallowsClick` is true once, if the press fired and its `up` came within `SWALLOW_CLICK_MS`. Any `down` clears a pending swallow.
- [ ] **Step 4: Run them and see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Wire it into `LinkPreview`** (`preview.ts`).
  - `onOver` and `onOut` return early unless `isHoverPointer(e.pointerType)`. So do the preview box's `pointerenter` and `pointerleave`.
  - On the container, `pointerdown`:
    - when `settings.linkPreview`, `pressPreviews(e.pointerType, this.view.ink?.tool != null)` and `linkFrom(e.target)` all hold, call `press.down(e.pointerId, e.clientX, e.clientY, link)`;
    - otherwise, call `press.cancel()`.
  - `pointermove` goes to `press.move`, `pointerup` to `press.up`, and `pointercancel` to `press.cancel`.
  - `onPress` calls `void this.show(link.anchor, link.href, link.dest)`.
  - A capture-phase `click` on the container calls `preventDefault()` and `stopPropagation()` when `press.swallowsClick()` is true. This keeps pdf.js's `onclick` and `TextCitations`' handler from following the link the long press previewed.
  - `hide()` also calls `press.cancel()`. Container scroll, zoom and rotation already call `hide()`.
  - Update the class doc comment: mouse hover, or a long press on touch.
- [ ] **Step 6: Restore the iOS callout rules** in `index.css`, which commit 3d41180 removed:
  - `-webkit-touch-callout: none` on `.pp-container .annotationLayer .linkAnnotation > a` and on `.pp-text-cites .linkAnnotation > a`;
  - `-webkit-touch-callout: none` on `.pp-container.pp-tool-ink`.
- [ ] **Step 7: Verify.** Run: `npm run typecheck && npm run lint && npm test && npm run build`. Expected: all pass. Production build: no Node names reported.
- [ ] **Step 8: Commit.** `feat: a long press previews a link or citation on touch`

### Task 3: Paper+ — mobile-emulation recheck

No new code unless a check fails. A failure gets a failing test (or, for wiring with no unit seam, the failing emulation step), a fix, and its own commit.

**Files:** whatever a failing check points at.

- [ ] **Step 1: Deploy and emulate.**
  - Run `npm run deploy:mobile`. Reload Paper+ in the test vault.
  - Call `app.emulateMobile(true)` through the Obsidian CLI `eval` with `vault=PaperPlusTest`.
  - Check `community-plugins.json` still lists `paper-plus`; Part 1 once saw it reset. If it was reset, re-enable with `app.plugins.enablePluginAndSave("paper-plus")`.
- [ ] **Step 2: Run each check** on `Papers/pdf` Attention, by synthetic `PointerEvent`/`TouchEvent`s through `eval`:
  - **Ink, pen:** with the pen tool on, a `pointerType: "pen"` stroke adds one stroke.
  - **Ink, finger:** with the pen tool on, a `touch` drag adds none.
  - **Pinch:** two touch pointers moving apart raise the reader's scale.
  - **Handle selection:** a programmatic `Selection` over text-layer spans, then `selectionchange`, shows the highlight bar.
  - **Long press, finger:** `pointerdown` (touch) on a link anchor, wait 600 ms → `.pp-link-preview` exists. Then `pointerup`, `pointerout`, `pointerleave` and `click` on the anchor → after 400 ms the preview is still there and the page didn't move.
  - **Long press, pen with a tool on:** the same with the pen tool on and `pointerType: "pen"` → no preview.
  - **Tap:** a quick `pointerdown`/`pointerup`/`click` on an internal non-citation link (a section reference) → the reader jumps.
  - **Settings tab:** no agent rows and no "Local agents" row; route options are automatic (Claude API key) and API.
  - **Toolbar:** at a 768 px wide window the toolbar's `scrollWidth <= clientWidth`, or it scrolls sideways as the README says.
  - **Errors:** `dev:errors` is empty.
- [ ] **Step 3: Restore.** `app.emulateMobile(false)`. Paper+ loads; its settings show the desktop rows.
- [ ] **Step 4: Ledger.** Record each check's result. A fix found here commits as `fix: <what>`.

### Task 4: Paper+ Agents — repository and agents

**Files** (in `/Users/duoan/Projects/obsidian-paper-plus-agents`):
- Create:
  - from Paper+, adjusted: `package.json`, `tsconfig.json`, `esbuild.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `tests/setup.ts`, `.gitignore`, `.npmrc`, `LICENSE` (MIT, same holder), `versions.json`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`;
  - `manifest.json`;
  - `src/bridge.ts`, `src/agents/spec.ts`, `src/agents/claudeCode.ts`, `src/agents/codex.ts`, `src/agents/antigravity.ts`, `src/agents/registry.ts`.
- Test: `tests/spec.test.ts`, `tests/claudeCode.test.ts`, `tests/codex.test.ts`, `tests/antigravity.test.ts`. Port them from Paper+ at `1cb7eb8~1` (`tests/agents.test.ts`, `claudeCode.test.ts`, `codex.test.ts`, `antigravity.test.ts`).

**Project files:**
- `package.json`:
  - name `obsidian-paper-plus-agents`, version `1.0.0`, `"type": "module"`;
  - scripts `typecheck`, `build`, `test`, `lint`, `deploy`, `version` as Paper+ has them, without CSS;
  - devDependencies: the same versions as Paper+ of `@types/node`, `esbuild`, `eslint`, `eslint-plugin-obsidianmd`, `obsidian`, `typescript`, `typescript-eslint`, `vitest`;
  - no runtime dependencies.
- `esbuild.config.mjs`: cjs, `platform: "browser"`, es2022, `external: ["obsidian", "electron", ...builtinModules]`; Node modules load by dynamic `import()` as before. No Node-free check.
- `manifest.json`: `{"id":"paper-plus-agents","name":"Paper+ Agents","version":"1.0.0","minAppVersion":"1.15.1","description":"Lets Paper+ write paper summaries with Claude Code, Codex or Antigravity on your computer, using the account you are signed in with.","author":"Duo An","isDesktopOnly":true}`.
- Workflows: Paper+'s, with `main.js` and `manifest.json` as the release files (no `styles.css`).

**Interfaces:**
- Consumes: Task 1's `AgentResult`. `src/bridge.ts` is a copy of Paper+'s `src/ai/bridge.ts` types and constants (`BRIDGE_VERSION`, the three event names, `AgentId`, `AgentInfo`, `AgentRequest`, `AgentResult`, `AgentsBridge`), not `AgentsLink` or `readBridge`. Its header says to keep it in step with Paper+'s.
- Produces (`src/agents/spec.ts`):
  - `AGENT_TIMEOUT_MS = 630_000`;
  - `unixCandidates`, `findAgent(spec, configured, home, exists, platform)`, `agentEnv`, `jsonLines`, `parseJson`, `lastLine` — as before;
  - `AgentJob = { args: string[]; stdin: string; files?: Record<string, string> }`;
  - `interface AgentSpec`:
    - `id`, `name`, `command`, `input: "pdf" | "text"`;
    - `candidates(home, platform)`;
    - `job(request: AgentRequest, dir: string): AgentJob`;
    - `parse(stdout: string, stderr: string): AgentResult`;
    - `cleanup?(stdout: string): string[] | null`.
- Produces (`registry.ts`): `AGENTS: Record<AgentId, AgentSpec>`, in "auto" order claude-code, codex, antigravity.

**What changes from the Paper+ code:**
- **Claude Code `job`:**
  - `--model request.model`, `--json-schema JSON.stringify(request.schema)`, `--system-prompt request.system`; every other argument as before.
  - stdin is one stream-json user message with content `[{type:"document", source:{type:"base64", media_type:"application/pdf", data: request.pdfBase64}}, {type:"text", text: request.prompt}]`.
- **Codex `job`:**
  - stdin is `request.prompt`; `schema.json` is `JSON.stringify(request.schema)`;
  - `-m request.model` only when it is non-empty.
- **Antigravity `job`:** the prompt is `request.prompt`; `--json-schema` and `--model` are taken from the request the same way.
- **`parse` returns, rather than throws:**
  - `{ok:true, output}` where `output` is the structured output, else the answer text parsed as JSON, unchecked; Paper+ checks it against its schema.
  - `{ok:false, failure:"refusal"|"max_tokens", message:""}` for Claude Code's stop reasons.
  - `{ok:false, failure:"agent", message}` with the agent's own words. Claude Code's "credit balance" on an API key appends `CLAUDE_CODE_ON_API_KEY`, which is Paper+'s former `S.claudeCodeOnApiKey` text, kept in `claudeCode.ts`.

- [ ] **Step 1: Scaffold.**
  - `mkdir` the folder, `git init -b main`, write the project files, run `npm install --offline`.
  - Expected: installs from cache. If it would download, stop and ask (Global Constraints).
- [ ] **Step 2: Port the tests** to the new interfaces:
  - a job's expectations take an `AgentRequest` (`{model:"m", system:"S", prompt:"P", pdfBase64:"QUJD", schema:{type:"object"}}`) and assert those values land where listed above;
  - `parse` expectations become `AgentResult`s;
  - the old "unparsable" cases now expect `{ok:true, output: <whatever was there>}`.
  - Add `"claude-code: refusal and max_tokens are their own failures"`.
- [ ] **Step 3: Run them and watch them fail.** Run: `npx vitest run`. Expected: FAIL, modules missing.
- [ ] **Step 4: Port the code** from `git -C /Users/duoan/Projects/obsidian-paper-plus show "1cb7eb8~1:src/ai/<file>.ts"`, changed as listed above.
- [ ] **Step 5: Verify.** Run: `npm run typecheck && npm run lint && npm test`. Expected: all pass.
- [ ] **Step 6: Commit** in the add-on repository. `feat: Paper+ Agents' agents: Claude Code, Codex and Antigravity`

### Task 5: Paper+ Agents — runner, plugin, deploy, the Mac check

**Files** (add-on repository):
- Create: `src/process.ts`, `src/node.ts`, `src/runner.ts`, `src/connect.ts`, `src/main.ts`, `scripts/deploy.mjs`, `README.md`
- Test: `tests/process.test.ts` (ported from `1cb7eb8~1`), `tests/runner.test.ts`, `tests/connect.test.ts`

**Interfaces:**
- Consumes: Task 4's `AGENTS`, `AgentSpec`, `findAgent`, `agentEnv`, `AGENT_TIMEOUT_MS`, bridge types.
- Produces:
  - `runProcess(spawn, bin, args, input, opts: { cwd; env; timeoutMs; signal?: AbortSignal }): Promise<ProcessResult>`. An abort kills the child, and the run resolves through `close` as before.
  - `interface RunnerDeps { home: string; platform: string; env: Record<string, string | undefined>; exists(path: string): boolean; makeDir(): string; writeFile(dir: string, name: string, content: string): void; removeDir(dir: string): void; spawn: typeof import("child_process").spawn; timeoutMs: number }`.
  - `class AgentRunner`:
    - `constructor(deps: RunnerDeps)`;
    - `find(id: AgentId, configured: string): string | null` (never throws);
    - `run(id: AgentId, path: string, request: AgentRequest): Promise<AgentResult>` (never rejects);
    - `stopAll(): void`.
  - `bridgeOf(runner: AgentRunner): AgentsBridge`: `version: 1`; `agents` from `AGENTS` (id, name, command, input).
  - `connect(events: Pick<Events, "on" | "trigger">, register: (ref: EventRef) => void, bridge: AgentsBridge): () => void`. It announces at once and on every `paper-plus:find-agents`, and returns the unload step, which triggers `paper-plus-agents:gone`.

- [ ] **Step 1: Write the failing tests.**
  - **Runner** (`tests/runner.test.ts`): fake deps record the calls; a fake spawn returns a child built on Node's `EventEmitter`, with `stdout`/`stderr` `PassThrough` streams, a `stdin` that records what it gets, and a `kill` that records the call.
    - `"a run writes the job's files into a new folder, runs there, and removes the folder"`. Codex: `schema.json` is written in `makeDir()`'s folder, the run's cwd is that folder, `removeDir` gets it after success and after a failure.
    - `"a program that can't start is agent-start"`. The child emits `error` → `{ok:false, failure:"agent-start", message: <the error's message>}`.
    - `"a run past the timeout is timeout"`.
    - `"Antigravity's cleanup runs after the answer"`. A second spawn gets `["conversations","clean","--yes",<id>]`.
    - `"stopAll kills a running agent and the run settles"`. The child is killed, the result is `{ok:false, failure:"agent", message: STOPPED}`, and the folder is removed. `STOPPED` is exported: "Paper+ Agents was turned off before the agent finished."
    - `"find expands ~ and doesn't fall back when a set path is missing"`.
  - **Handshake** (`tests/connect.test.ts`), with a fake `Events` like Paper+'s `tests/bridge.test.ts`:
    - `"announces itself when connected, answers find-agents, says gone on unload"`;
    - `"Paper+'s readBridge accepts what it announces"`: copy Paper+'s `readBridge` predicate into the test and expect it to return the bridge.
- [ ] **Step 2: Run them and watch them fail.** Run: `npx vitest run tests/runner.test.ts tests/connect.test.ts tests/process.test.ts`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.**
  - **`process.ts`:** port it and add `signal`.
  - **`node.ts`:** `loadNodeModules()` as before, including `fs`, `os`, `path`, `child_process`.
  - **`runner.ts`:**
    - one `AbortController` per runner; `stopAll` aborts it and makes a new one;
    - `run` builds `agentEnv(env, path, platform)`, `makeDir()`, the spec's job, and `writeFile`s;
    - `runProcess` → spec `parse`, then `cleanup`;
    - `removeDir` in `finally`;
    - a start error → agent-start, timed out → timeout, aborted → `STOPPED`.
  - **`connect.ts`:** as in the interface.
  - **`main.ts`:**
    - `onload` loads Node modules, builds the runner with real deps (`os.homedir()`, `process.platform`, `process.env`, `fs.existsSync`, `fs.mkdtempSync(path.join(os.tmpdir(), "paper-plus-"))`, `fs.writeFileSync`, `fs.rmSync(dir, {recursive:true, force:true})`, `childProcess.spawn`, `AGENT_TIMEOUT_MS`), then `connect(this.app.workspace, …)`;
    - `onunload` runs `runner.stopAll()`, then the unload step.
  - **`scripts/deploy.mjs`:** copies `main.js` and `manifest.json` into `PaperPlusTest/.obsidian/plugins/paper-plus-agents/`; `PP_VAULT` overrides it, as in Paper+.
  - **`README.md`:**
    - what it is, and that it needs Paper+;
    - what it runs (`claude`, `codex`, `agy`), only when Paper+ asks for a summary;
    - where: a new empty folder under the system temp folder, deleted afterwards;
    - what each run can do: no tools, MCP, settings or session for Claude Code; read-only, tools off for Codex; sandboxed for agy;
    - that the paper goes to the agent's provider under the user's sign-in;
    - no network of its own, no telemetry;
    - install, and a disclosure line as Obsidian's developer policies ask for plugins that run programs.
- [ ] **Step 4: Verify.** Run: `npm run typecheck && npm run lint && npm test && npm run build`. Expected: all pass.
- [ ] **Step 5: The Mac check in the test vault.**
  - **Fake agent:** a fake `claude` in the scratchpad, a Node script. It reads stdin and prints an `init` line and a `result` line with `structured_output` set to a valid summary (`one_line:"Fake one line"`, …). It also writes the argv it got to a file next to itself.
  - **Setup:** `npm run deploy` here; enable `paper-plus-agents` with `app.plugins.enablePluginAndSave`.
  - **Both load orders:** with the add-on on, disable and enable Paper+; then with Paper+ on, disable and enable the add-on. Each time `app.plugins.plugins["paper-plus"].agents.state` is `"connected"`. Disabling the add-on makes it `"missing"` at once, and the settings tab shows the install hint.
  - **Fake run:**
    - save Paper+'s `agentPaths["claude-code"]` and `summaryBackend`, then set them to the fake path and `claude-code`;
    - run Generate summary on the Attention note;
    - the note's AI Summary block contains "Fake one line";
    - the recorded argv has `--json-schema` and `--tools ""`;
    - no `paper-plus-*` folder is left under `os.tmpdir()`.
  - **Restore:** the note's text and both settings.
- [ ] **Step 6: Commit** in the add-on repository. `feat: Paper+ Agents runs agents for Paper+`

### Task 6: Paper+ — README and the iPad checklist

**Files:**
- Modify: `README.md`
- Create: `docs/ipad-checklist.md`

- [ ] **Step 1: README.**
  - **Restore** the iPad passages commit 3d41180 removed (`git show 3d41180 -- README.md`):
    - the opening line targets macOS and iPadOS;
    - Pencil draws while fingers scroll, and the Scribble note;
    - the Touch section (pinch, handle selection, phone toolbar);
    - double-tap and squeeze aren't available;
    - the `PP_VAULT` deploy note, plus `npm run deploy:mobile`.
  - **Add** "long-press a link or citation to preview where it goes" to the Touch section.
  - **Rewrite the summary route:** on a computer with Paper+ Agents installed, Paper+ can use a coding agent you're signed in to; otherwise, or on iPad, your Claude API key.
  - **Privacy:** Paper+ itself runs no programs and reads nothing outside the vault; Paper+ Agents does, as its README says.
  - **Remove** "tested on macOS only".
- [ ] **Step 2: `docs/ipad-checklist.md`.** Each line is a step with what should happen.
  - **iPad (test vault):**
    - open, dark mode, toolbar fits;
    - Pencil pressure; fingers scroll with a tool on; palm while drawing;
    - pinch centers on the fingers;
    - handle selection shows the highlight bar; tapping a highlight opens its comment;
    - tapping a citation opens the browser (or jumps, per setting);
    - long press shows the preview and lifting keeps it; tapping elsewhere closes it; a long press on a found citation (a PDF without links) does the same;
    - Generate summary with an API key; a saved agent falls back to the key with its notice;
    - no agent rows in settings;
    - annotate offline on the iPad and the Mac, sync, and both see everything;
    - export.
  - **Mac with both plugins:**
    - both load orders; turning the add-on off shows the hint at once;
    - a real agent summary — the user's call, it spends from their account.
  - **Record:** the iPadOS version.
- [ ] **Step 3: Verify.**
  - Run: `npm run lint && npm test && npm run build`. Expected: pass.
  - Run: `npm run deploy:mobile`. Expected: "(iPad test build: isDesktopOnly false)".
  - Check: `git diff main -- manifest.json` shows no `isDesktopOnly` change.
- [ ] **Step 4: Commit.** `docs: iPad in the README, and the iPad checklist`
