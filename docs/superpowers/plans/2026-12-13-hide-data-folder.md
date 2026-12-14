# Hide the Annotation Data Folder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The annotation data folder (default `Papers/_data`) doesn't show in Obsidian's file list unless the user turns on **Show annotation data in the file list**.

**Architecture:** A small controller marks the data folder's file-list entry (`.tree-item.nav-folder` whose `.nav-folder-title` has `data-path` = the folder) with the class `pp-hidden-folder`, which `styles.css` hides. A `MutationObserver` on each file explorer re-marks after the list re-renders; `layout-change` attaches to explorers opened later; saving settings re-applies; unloading removes the marks.

**Tech Stack:** TypeScript, Obsidian API, vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-hide-data-folder-design.md`

## Global Constraints

- No `<style>` or `<link>` elements, no `element.style` writes (directory lint): hide by class only.
- Only public Obsidian API plus the file list's DOM; never call `app.vault.setConfig` or change Obsidian's Excluded files.
- Data files are not moved, renamed or rewritten.
- Default: hidden (`showDataInFileList: false`).

## Review Focus

- The file list re-renders (a folder collapsed/expanded, a file added under `Papers`, the explorer closed and reopened): the folder stays hidden. → vault check in Task 2, step 5.
- The data folder setting is changed: the old folder reappears, the new one hides. → Task 2, step 5.
- The plugin is turned off: the folder reappears. → Task 2, step 5.
- A data folder path with spaces or quotes: still hidden (match by attribute value, not by an unescaped selector). → Task 1 test `folderToHide` keeps the path verbatim; Task 2 compares `dataset.path` with `===`.
- The toggle is turned on: the folder shows at once, without reloading. → Task 2, step 5.

---

### Task 1: The rule and the global CSS class

**Files:**
- Create: `src/store/fileListHiding.ts`
- Modify: `src/settings.ts`, `scripts/scope.ts`, `src/styles/index.css`
- Test: `tests/fileListHiding.test.ts`, `tests/scopeCss.test.ts`

**Interfaces:**
- Produces: `HIDDEN_FOLDER_CLASS = "pp-hidden-folder"`; `folderToHide(settings: { dataFolder: string; showDataInFileList: boolean }): string | null`; setting `showDataInFileList: boolean` (default `false`, loaded with `typeof raw.showDataInFileList === "boolean"`).

- [ ] **Step 1: Write the failing tests**

```ts
// tests/fileListHiding.test.ts
expect(folderToHide({ dataFolder: "Papers/_data", showDataInFileList: false })).toBe("Papers/_data");
expect(folderToHide({ dataFolder: "Papers/_data", showDataInFileList: true })).toBeNull();
expect(folderToHide({ dataFolder: "", showDataInFileList: false })).toBeNull();
expect(folderToHide({ dataFolder: "My \"Papers\"/data", showDataInFileList: false })).toBe("My \"Papers\"/data");
// tests/scopeCss.test.ts
expect(scopeSelector(".nav-folder.pp-hidden-folder")).toBe(".nav-folder.pp-hidden-folder");
expect(scopeSelector(".pp-hidden-folder")).toBe(".pp-hidden-folder");
```
Also in the settings test (if one loads defaults): `DEFAULT_SETTINGS.showDataInFileList === false`.

- [ ] **Step 2: Run** `npx vitest run tests/fileListHiding.test.ts tests/scopeCss.test.ts` — Expected: FAIL (module missing; selector gets `.pp-view ` in front).
- [ ] **Step 3: Implement** `folderToHide` and the constant; the setting; in `scopeSelector`, selectors whose first compound contains `.pp-hidden-folder` stay global (like `.pp-modal`); CSS rule `.nav-folder.pp-hidden-folder { display: none; }` with a comment.
- [ ] **Step 4: Run** the same tests — Expected: PASS; `npm run build` then `grep -c "^.nav-folder.pp-hidden-folder" styles.css` → 1.

### Task 2: Marking the file list, the toggle, the README

**Files:**
- Modify: `src/store/fileListHiding.ts`, `src/main.ts`, `src/settingsTab.ts`, `src/strings.ts`, `README.md`

**Interfaces:**
- Consumes: `folderToHide`, `HIDDEN_FOLDER_CLASS`, `showDataInFileList`.
- Produces: `class DataFolderHider { constructor(plugin: Plugin, path: () => string | null); refresh(): void }` — the constructor registers `layout-change` (attach to new `file-explorer` leaves), runs `refresh()` on layout ready, and registers cleanup (disconnect observers, remove the class everywhere). `refresh()` re-marks every observed explorer: remove the class from entries whose title `dataset.path !== path`, add it to the `.nav-folder` parent of the title whose `dataset.path === path`. Observer callbacks are batched with `requestAnimationFrame`; observe `{ childList: true, subtree: true }` (the class change itself is not a childList mutation, so no loop).

- [ ] **Step 1:** Implement `DataFolderHider`; create it in `onload` as `this.dataHider = new DataFolderHider(this, () => folderToHide(this.settings))`; `saveSettings()` calls `this.dataHider.refresh()` after saving.
- [ ] **Step 2:** Settings tab: toggle `showDataInFileList` right after the data folder setting. Strings: `settingShowDataInFileList: "Show annotation data in the file list"`, `settingShowDataInFileListDesc: "Off: the annotation data folder is hidden in Obsidian's file list. Its files stay in the vault and still sync."`
- [ ] **Step 3:** README: say the folder is hidden in the file list by default (toggle name), and that to keep it out of search and graph too, add it under Settings → Files and links → Excluded files (replacing the graph-filter advice).
- [ ] **Step 4:** `npx tsc --noEmit && npx eslint . && npx vitest run` — Expected: all pass, no lint errors.
- [ ] **Step 5: Vault check** (`npm run deploy`, `plugin:reload id=paper-plus`, then `eval` in `vault=PaperPlusTest`): the `Papers/_data` entry is `display: none`; collapse and expand `Papers` → still hidden; detach the file explorer leaf and reopen it → hidden; set `showDataInFileList = true` + `saveSettings()` → visible; set back → hidden; set `dataFolder` to another existing folder → old visible, new hidden, then restore; `plugin:disable` → visible, `plugin:enable` → hidden; `dev:errors` shows nothing new.
- [ ] **Step 6: Commit** `feat: the annotation data folder is hidden in the file list` with `src/`, `scripts/scope.ts`, `tests/`, `README.md`.
