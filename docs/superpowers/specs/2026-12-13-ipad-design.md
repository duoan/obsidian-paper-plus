# Paper+ on iPad — design

## Intent

Read papers on an iPad with Apple Pencil in Paper+, and see the same highlights and ink on the Mac through iCloud, and the other way round. Mac users who write summaries with a local agent (Claude Code, Codex, Antigravity) keep that route.

**Why now.** The Mac version is stable: 1.1.0 is published, and CI passes on macOS, Windows and Linux. iPad support was built once (2026-12-10) and then dropped for one reason. Obsidian requires any plugin that uses Node to be marked desktop-only, and the local-agent route runs programs through Node (`child_process`, `fs`, `os`, `path`). The user chose to keep that route by moving it into a separate desktop plugin.

## Goals

- Paper+ installs on iPad (and iPhone) from Community plugins: `isDesktopOnly: false`.
- **Reading.** Same reader as on the Mac, dark mode included. The toolbar fits a narrow screen.
- **Ink.** The Pencil draws with pressure. Fingers scroll and pinch-zoom. A palm resting on the screen while drawing doesn't scroll, zoom or draw.
- **Text annotations.** Text selected with iOS selection handles gets the highlight bar. Tapping a highlight opens its comment.
- **Citations.** A tap opens the cited paper in the browser (or jumps, per the setting). A long press shows the preview that hovering shows on the Mac. This applies both to PDFs with their own links and to citations Paper+ finds in the text.
- Import by arXiv or DOI, summaries through the Claude API key, and export of an annotated PDF all work on iPad.
- **Sync.** The existing per-device data files, unchanged. Each device writes only its own files and reads all of them.
- **Paper+ Agents.** The local-agent summaries live on in a new desktop-only plugin. A Mac user who installs it keeps summarizing exactly as today.

## Non-goals

- Local agents on iPad. iOS can't run them.
- iPhone polish beyond "the toolbar fits and nothing breaks".
- Testing on Android. It should work there too, but isn't tested.
- New reading or annotation features. This is parity with the Mac.

## Anti-goals (failures even if it technically works)

- A Mac user who summarizes with Claude Code updates Paper+ and loses summaries with no hint of what to do.
- Mouse, trackpad or keyboard behavior on desktop changes.
- The annotation data format changes, or data files have to be migrated.
- Either plugin reaches into the other's internals (`app.plugins`, private fields). The two talk through public API only.
- The iPad release ships before it has been tried on the user's own iPad.

## Constraints

- **Obsidian's rule:** a plugin that uses Node or Electron APIs is desktop-only. Paper+ must therefore contain no Node use at all, not even behind a `Platform` check.
- **Bundled libraries count too.** The bundled pdf.js keeps Node-only branches: `process.getBuiltinModule("fs")`, `"fs/promises"`, `"module"`, `"stream"` and `"url"`. They run only under Node, but the directory's Behavior scan reads the text. The 1.0.0 and 1.0.1 scans gave Warnings for `fs` and `child_process`; we assumed both came from the agent code. Whether a scan of a plugin that isn't desktop-only treats them as Errors is unknown, and the scan runs only on a real release.
- **The directory reads `manifest.json` from main.** Setting `isDesktopOnly: false` there before the release would offer the 1.1.0 build to iPads. That build loads Node when it starts.
- **Newer JavaScript.** pdf.js 6.5 calls `Map.prototype.getOrInsertComputed` (50 places), `Promise.try` and `RegExp.escape` without checking for them. An iPad on an older iPadOS may lack them. Paper+ has never opened a PDF on a real iPad.
- **Public API only.** `Events.on` and `Events.trigger` on `app.workspace` are public and accept custom event names.
- **Testing.** The iOS Simulator can't run Obsidian. Code paths are tested on the Mac with Obsidian's mobile emulation (`app.emulateMobile(true)`, in the test vault only) and synthetic touch events, as on 2026-12-10. The real iPad is tested by the user with a checklist; the test vault is in iCloud, so it opens on the iPad as is.
- **Community directory.** Each plugin is its own repository with `manifest.json` at the root. A new plugin goes through the directory's review, which can take days or weeks.
- **Approvals.** The repositories are public. Each of these needs the user's OK first:
  - creating a repository;
  - submitting to the directory;
  - each tag and each GitHub release;
  - each paid model call, including a Claude Code run on the user's account.
- **Dev rules.** Develop only in the PaperPlusTest vault. Make one commit per finished feature.

## Approaches (chosen 2026-12-13)

- **A. Move the agent route into a desktop-only add-on (chosen).** Paper+ goes to iPad with nothing lost. Agent users install one more plugin. Costs:
  - a second plugin to publish and maintain;
  - the release order matters (see §5).
- **B. Drop local agents and summarize through the API key only.** Simplest. But summarizing on a Claude subscription, at no API cost, is lost. That is the reason iPad was dropped on 2026-12-10.
- **Rejected: keep Node in Paper+ behind `Platform` checks and mark it as not desktop-only.** This breaks Obsidian's rule, and the directory review flags it.

## Design

### 1. The split

**Paper+ Agents**
- id `paper-plus-agents`, `isDesktopOnly: true`.
- Its own public repository, `duoan/obsidian-paper-plus-agents`, with its own build, lint, tests, CI and release workflow, modeled on Paper+'s.
- It holds everything that runs a program:
  - finding each agent (the configured path, else the usual install places);
  - each agent's command line (Claude Code, Codex, Antigravity): arguments, stdin, files written to the run folder, reading the answer out of the program's output, and the cleanup run;
  - the empty run folder under the system temp folder, the PATH and environment, and the timeout.
- Today this code lives in `src/ai/agent.ts` (except route choice), `claudeCode.ts`, `codex.ts`, `antigravity.ts`, `process.ts` and `node.ts`, with their tests (`tests/agents.test.ts` and related).
- It has no settings tab and no commands. It only offers itself to Paper+ (§2). Its README says what it runs and why. Running programs must be disclosed in the directory listing.

**Paper+ keeps**
- when to summarize;
- the model-facing request: instructions, known concepts, the PDF or its text, and the JSON schema;
- choosing the route (§3);
- checking the answer against its summary schema, so the add-on can never write junk into a note;
- writing the note and its keywords;
- the agent settings: paths and models. They already live in Paper+'s data, so nobody's settings move.

Paper+ loses `child_process`, `fs`, `os` and `path`, and `loadNodeModules()` goes away.

### 2. How the two plugins find each other

They use workspace events, and work in either load order:
- **Paper+ Agents**
  - On load, it triggers `paper-plus-agents:ready` with its bridge object.
  - It listens for `paper-plus:find-agents` and answers that with `ready` again.
  - On unload, it triggers `paper-plus-agents:gone`.
- **Paper+**
  - It listens for `ready` and `gone`.
  - It triggers `paper-plus:find-agents` once it has loaded.

The bridge is versioned (`version: 1`). It offers:
- the list of agents (id, name, command, whether it reads the PDF or text);
- `find(id, configuredPath) → path | null`;
- `run(id, request) → result`.

The request carries everything model-facing, built by Paper+: the model, the instructions, the PDF (base64) or the text, and the JSON schema. The result is either the agent's structured output, or a failure (`agent` with the agent's own words, `agent-start`, or `timeout`). Paper+ maps a failure to its existing messages.

A bridge with a version Paper+ doesn't know counts as missing, with a hint to update both plugins.

### 3. Choosing the summary route (Paper+)

- **Setting values are unchanged:** `auto`, `claude-code`, `codex`, `antigravity`, `api`.
- **Dropdown.** Agent entries appear only while Paper+ Agents is connected. A saved agent choice is kept even when the add-on isn't there, for example on the iPad, where settings arrive from the Mac.
- **`auto`:** the first agent the add-on finds, else the API key.
- **Saved agent, desktop without the add-on:** the summary is not silently switched to the API key; this keeps the existing rule. A notice says that Claude Code summaries now come from Paper+ Agents, to install it from Community plugins, or to switch to the API key.
- **Saved agent, mobile:** agents can't exist there. The summary uses the API key if one is set, and the notice says so ("… with the Claude API; Claude Code isn't available on this device"). Otherwise it asks for a key.
- **Settings tab.**
  - On desktop without the add-on, one line under the route dropdown points to Paper+ Agents.
  - On mobile, agents aren't mentioned.
  - The agent path and model rows show only while the add-on is connected.
- **After updating.** On a desktop without the add-on whose saved choice is an agent **or `auto`**, a one-time notice explains the move and names Paper+ Agents. "Shown" is remembered per device, in local storage.
  - `auto` is the default, so most agent users never picked one. Without Node, Paper+ can't tell whether an agent is installed, so it can't tell which `auto` users relied on one.
  - The notice therefore goes to every such desktop. It tells them, before their next summary, that without Paper+ Agents `auto` uses the API key, which is billed per call. Users who only ever used the key see it once.

### 4. iPad reading and annotating

**Restore what 3d41180 removed:**
- `isDesktopOnly: false`;
- the mobile canvas limit (8,388,608 pixels per page);
- `-webkit-touch-callout: none` on links and while an ink tool is on;
- the iPad text in the README.

**Recheck what stayed in the source since 2026-12-10** in mobile emulation. None of it has been exercised since.
- Pencil draws, fingers scroll, palm rejection (`src/ink/input.ts`);
- pinch zoom (`src/reader/pinch.ts`);
- the highlight bar after an iOS handle selection (`src/annotations/selection.ts`);
- the narrow toolbar.

**Adapt what came after 2026-12-10:**
- **Link and citation preview.** Today it opens on `pointerover` (mouse). On touch:
  - a long press on a link shows the preview;
  - a tap follows the link as the setting says;
  - moving the finger cancels the long press.
- **Citations found in the text** (`.pp-text-cites`): the same tap and long-press behavior.
- No other mouse-only UI was found. `preview.ts` is the only `pointerover` user.

**Missing JS built-ins.** When `Map.prototype.getOrInsert`, `getOrInsertComputed`, `Promise.try` or `RegExp.escape` is missing, Paper+ installs a version that follows the standard:
- only when the built-in is missing;
- in the page and in the pdf.js worker (a separate global).

Anything else missing still gets the "can't run the reader here" view (`missingPdfjsFeatures`).

**No Node in the bundle.** The build removes pdf.js's Node-only branches, so `main.js` names no Node module (`getBuiltinModule(...)`, `fs`, `child_process` …).
- The change is a fixed text transform. The build stays byte-for-byte reproducible for the directory's check.
- A test over the built `main.js` fails if a Node module name comes back, for example after a pdf.js update.

### 5. Release order

1. **The iPad first.** Before anything public, the reader has to open a PDF on the user's iPad.
   - Paper+ gets the built-in fallbacks, the Node-free bundle, and the agent route behind the bridge.
   - A test build goes to the test vault. The deploy step writes `isDesktopOnly: false` into the deployed copy only.
   - The user opens it on the iPad. If it doesn't run, the work stops and comes back to the user before a second plugin exists.
2. **The rest, on both sides.** Touch work in Paper+; Paper+ Agents built in its new repository.
3. **Publishing the add-on.** Create the Paper+ Agents repository, release 1.0.0, and submit it to the directory. Each step needs the user's OK.
   - The directory's review is an automated scan (releases, dependencies, build check, manifest, source, behavior), as it was for Paper+. So the add-on can be listed before any released Paper+ uses it.
   - If the listing stalls for more than a week, ask the user whether to wait or ship anyway with install-by-hand instructions.
4. **Full checks.** The user runs `docs/ipad-checklist.md` on the iPad, and on the Mac with both plugins.
5. **Release Paper+ 1.2.0** once Paper+ Agents is listed. `isDesktopOnly: false` goes into main's `manifest.json` in the release commit itself, not before. This way no agent user is left without a normal way to install the add-on.

## Testing

- **Unit tests.**
  - Paper+: route choice (with or without the add-on, desktop or mobile, each saved value); the bridge handshake in both load orders and an unknown version; the request built for PDF and text agents; failure mapping.
  - Paper+ Agents: the agent tests move with the code.
- **On the Mac (test vault).**
  - With and without the add-on, in both load orders. Disabling the add-on makes Paper+ drop it at once.
  - A real agent summary end to end only with the user's OK, since it spends from their account.
- **Mobile emulation (test vault).**
  - No Node is reached.
  - Touch paths: ink with pen and finger, pinch, handle selection, long-press preview, tap on a citation.
  - The settings tab without agent rows.
- **Real iPad.** The user runs the checklist. Nothing is released until they have.

## Decided by the user

- Support iPad (2026-12-13).
- Move local agents into a separate desktop plugin, rather than dropping them (2026-12-13).
- Keep the annotation storage as is, with the data folder hidden in the file list. This is already shipped on main.

## Calls I made (the user can overrule)

- Name, id and repository: Paper+ Agents, `paper-plus-agents`, `duoan/obsidian-paper-plus-agents`.
- The add-on has no settings tab. Agent settings stay in Paper+ and show only while it's connected.
- Workspace events as the bridge.
- On mobile, a saved agent choice falls back to the API key. On desktop, it is reported instead.
- Paper+ 1.2.0 waits until Paper+ Agents is listed.
- A one-time notice after updating, for desktop users without the add-on whose saved choice is an agent or `auto`.
- Fill in missing JavaScript built-ins, only where missing, rather than giving up on older iPads.
- Strip pdf.js's Node-only branches at build time, with a test, rather than risking the release scan.
- A device check on the real iPad before any public step. `isDesktopOnly: false` reaches main only in the release commit.

## Left to the builder

- The exact bridge types and event payloads.
- Long-press timing and movement tolerance.
- How agent code is copied into the new repository (with its history or fresh).
- Whether the work happens on a branch or on main. Either way, the manifest on main stays desktop-only until the release commit.
- The checklist's wording.
- Settings and notice wording, following the existing strings style.
