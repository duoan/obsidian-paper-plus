# P2 Text Annotations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Highlights, underlines, comments and sticky notes on PDFs. They are stored in a per-device markdown log that iCloud can't break, and are shown in the PDF and in the paper note.

**Architecture:**
- `src/store/` holds a generic per-device record log: one file per device, merged last-writer-wins on read. It is used for annotations now and for ink in P3.
- `src/annotations/` holds the annotation model, its markdown codec, geometry, the page layer, the selection popup, the editor popover, and the note code block.
- PaperView gets an `AnnotationController`, created in `onload` like the citation controller.

**Tech Stack:** TypeScript, Obsidian API (Vault, MetadataCache, MarkdownRenderChild, Scope), pdf.js 6.5 viewer events, vitest.

**Spec:** docs/superpowers/specs/2026-12-09-paper-plus-design.md (§1 device id, §4 store, §5 text annotations, §6 undo for annotations)

## Global Constraints

- Each device writes only its own files: `annotations.<deviceId>.md` in `<dataFolder>/<paperKey>/`. It reads every `annotations.*.md` in that folder, including iCloud conflict copies such as `annotations.mac-3f9a 2.md`.
- Merge rule: for each id, the record with the largest `ts` wins. A tie goes to the larger JSON string, so every device agrees. Tombstones (`deleted: true`) hide a record.
- The device id lives in `app.saveLocalStorage`/`loadLocalStorage` (per device, never synced). Format: `<platform>-<4 hex>`.
- Annotation data must stay readable markdown. Each record is a callout plus a `%%pp {json}%%` comment. The JSON is the source of truth. `%` inside the JSON is escaped as `%`, so a `%%` in a comment can't end the Obsidian comment early.
- The plugin modifies only notes that carry `pp-key`, and never overwrites a file it didn't create.
- No network calls in P2.
- Desktop first. iPad adaptation (Pencil, touch selection) is a final phase, per the user.

## Review Focus

1. **Two devices edit offline, then sync.** Both sets of annotations survive. An edit to the other device's annotation wins over the original. Deleting the other device's annotation sticks. → Task 3 store tests with two fake devices.
2. **An iCloud conflict copy** (`annotations.mac-3f9a 2.md`) contributes its records, and the next save doesn't drop them → Task 3 test.
3. **A comment containing `%%`, `>` lines, blank lines or JSON-like text** round-trips exactly → Task 2 codec tests.
4. **Zoom, rotation and re-render** keep highlights on the same words, because rects are stored in PDF space → Task 4 geometry tests with rotated and scaled viewports, plus a CLI check after zooming.
5. **The note code block in a note without `pp-key`**, or for a paper with no annotations, shows a short message instead of throwing → Task 7 test for `annotationsToMarkdown` and the processor's empty states.

---

### Task 1: Device id, paper key, log merge (pure)

**Files:** Create `src/store/device.ts`, `src/store/paperKey.ts`, `src/store/log.ts`, `tests/log.test.ts`, `tests/paperKey.test.ts`, `tests/device.test.ts`

**Interfaces (produces):**
- `export interface LogRecord { id: string; ts: number; deleted?: boolean }`
- `export function mergeRecords<T extends LogRecord>(lists: T[][]): Map<string, T>`: LWW per id; on a tie the larger `JSON.stringify` wins.
- `export function liveRecords<T extends LogRecord>(merged: Map<string, T>): T[]`: drops tombstones.
- `export function nextTs(prev?: { ts: number }, now = Date.now()): number`: returns `max(now, prev.ts + 1)`.
- `export function newId(): string`: 8 base36 characters from `crypto.getRandomValues`.
- `export function makeDeviceId(platform: string, rand: () => number): string`. `getDeviceId(app)` loads it, or creates and saves it under the key `paper-plus-device-id`.
- `export function paperKeyFor(ids: { arxiv?: string; doi?: string } | null, fileName: string): string`:
  - arXiv: `1706.03762`; for old-style ids, `/` becomes `-` (`hep-th-9901001`).
  - DOI: `doi-` + the DOI lower-cased with every run of characters outside `[a-z0-9.]` turned into `-`.
  - Otherwise: the file-name slug without `.pdf`, lower-cased, runs of non-`[a-z0-9]` turned into `-`, trimmed of `-`, at most 80 characters. Empty becomes `paper`.
- `export function isLogFileName(name: string, kind: "annotations" | "ink"): boolean` and `ownLogFileName(kind, deviceId)`.

- [ ] Tests:
  - LWW: newer wins; a tombstone newer than the record hides it; a record newer than the tombstone revives it; a tie is decided the same whichever order the input arrives in.
  - `nextTs` with a peer clock ahead.
  - Key examples for each branch.
  - `isLogFileName("annotations.mac-3f9a 2.md")` is true; `ink.x.md` for annotations is false.
  - The device-id format matches `/^[a-z]+-[0-9a-f]{4}$/`.
- [ ] RED → implement → GREEN → commit `feat: record log merge, device id and paper keys`

### Task 2: Annotation model and markdown codec (pure)

**Files:** Create `src/annotations/model.ts`, `src/annotations/codec.ts`, `tests/codec.test.ts`

**Interfaces:**
- `export type AnnotationKind = "highlight" | "underline" | "note"`
- `export interface Annotation extends LogRecord { kind: AnnotationKind; page: number; rects: PdfRect[]; color: string; quote?: string; comment?: string; created: number; author: string }`. `PdfRect = [x1, y1, x2, y2]` in PDF user space, normalized so `x1<x2` and `y1<y2`. A note uses a single rect: the icon's point box.
- `export function encodeAnnotations(records: Annotation[], ctx: { pdfPath: string; paperKey: string; deviceId: string; colorName: (hex: string) => string }): string`:
  - Frontmatter: `pp-data: annotations`, `pp-key`, `device`.
  - Then one line: `This file is written by Paper Plus on one device. Edit annotations in the PDF.`
  - Live records sorted by page, then by top edge descending. Each record is written as:
    ```
    > [!pp-highlight|<colorName>] [[<pdfPath>#page=<p>&ann=<id>|p.<p>]]
    > <quote lines>
    >
    > <comment lines>
    > %%pp <json>%%
    ```
    The quote and comment sections are left out when empty.
  - Tombstones are written as a bare `%%pp <json>%%` paragraph.
- `export function decodeAnnotations(text: string): Annotation[]`: every `%%pp (...)%%` match is JSON-parsed and validated. Invalid entries are skipped, never thrown.
- [ ] Tests:
  - Round-trip of highlight, underline, note and tombstone.
  - A comment with `%%`, `> quote`, blank lines and `{"a":1}` comes back identical.
  - Garbage between blocks is ignored.
  - Records with a missing `id` or `ts` are skipped.
  - Output sorting.
- [ ] RED → implement → GREEN → commit `feat: annotation markdown codec`

### Task 3: Per-device record store

**Files:** Create `src/store/recordStore.ts`, `src/store/vaultIO.ts`, `tests/recordStore.test.ts`

**Interfaces:**
- `export interface VaultIO { list(folder: string): Promise<string[]>; read(path: string): Promise<string | null>; write(path: string, data: string): Promise<void> }`. `obsidianVaultIO(app)`: `list` reads the folder's TFolder children, falling back to `adapter.list` when the folder isn't indexed yet; `write` uses create or modify, creating folders as needed.
- `export class RecordStore<T extends LogRecord>`:
  - Constructor `(io: VaultIO, folder: string, kind: "annotations" | "ink", deviceId: string, codec: { encode(records: T[]): string; decode(text: string): T[] }, saveDelayMs = 400)`.
  - `load(): Promise<void>`: reads every log file of `kind` in `folder`. The own file seeds `own`.
  - `all(): T[]`: merged and live.
  - `get(id)`.
  - `put(record: T): void`: sets `ts = nextTs(existing)`, stores the record in `own`, notifies, and schedules a save.
  - `remove(id): void`: writes a tombstone.
  - `flush(): Promise<void>`.
  - `onChange(cb): () => void`.
  - `reloadFrom(path)`: re-reads after an external change. Files that aren't log files of `kind` are ignored.
  - The own file is written whole from `own` (latest per id, tombstones included). A write is skipped when the content equals the last write.
- [ ] Tests, using an in-memory VaultIO:
  - Two stores (devices A and B) on one folder. A puts h1, B loads and sees h1, B edits h1 → B's file holds the newer h1 and A's `reloadFrom` sees the edit. B removes h1 → A sees nothing after reload.
  - A conflict copy file's record is visible.
  - `put` never touches A's file from B.
  - `flush` writes once after several puts.
- [ ] RED → implement → GREEN → commit `feat: per-device record store`

### Task 4: Geometry (pure)

**Files:** Create `src/annotations/geometry.ts`, `tests/geometry.test.ts`

**Interfaces:**
- `type Viewport = { width: number; height: number; transform: number[] }`
- `pdfRectFromFractions(r: {x0,y0,x1,y1}, vp): PdfRect`: fractions of the page box go to PDF space through the inverse transform.
- `fractionsFromPdfRect(r: PdfRect, vp): {left, top, width, height}`: used for rendering, as fractions of the page box.
- `mergeLineRects(rects: DOMRectLike[]): DOMRectLike[]`:
  - Drops rects narrower or shorter than 1px, and rects taller than 3× the median height.
  - Merges rects whose vertical overlap is at least 50% of the smaller one and whose horizontal gap is under the line height.
- `hitTest(point: [x, y] (PDF space), annotations, tolerance = 2): Annotation | null`: rects contain the point (an underline counts its whole line box); a note counts a 16pt box. Among hits, the latest `created` wins.
- [ ] Tests:
  - Round-trip of fractions → PDF → fractions for viewports at rotation 0/90/180/270, at scales 1 and 2.5, and with a viewBox offset. Expected transforms are copied from pdf.js's PageViewport formula; the test constructs them literally.
  - `mergeLineRects` on two lines split into 5 spans.
  - Hit priority.
- [ ] RED → implement → GREEN → commit `feat: annotation geometry`

### Task 5: Page layer, selection popup, creating highlights

**Files:**
- Create `src/annotations/controller.ts` (`AnnotationController`), `src/annotations/layer.ts`, `src/annotations/selection.ts`.
- Modify `src/reader/PaperView.ts`, `src/settings.ts` + `src/settingsTab.ts` (`dataFolder` default `Papers/_data`, `notesFolder` default `Papers`, `palette` of 5 `{color, name}` with defaults yellow `#ffd400`, red `#ff6666`, green `#5fb236`, blue `#2ea8e5`, purple `#a28ae5` and empty names), `src/styles/index.css`, `src/strings.ts`, `tests/settings.test.ts`.

**Behavior:**
- Paper identity, resolved once per document:
  1. A note whose frontmatter `pdf` links to this file and has `pp-key` → that key.
  2. Otherwise `paperKeyFor(identifyPaper(file.name, page1Text, metadataDoi), file.name)`.
  - Then `RecordStore` on `<dataFolder>/<key>`.
- Layer:
  - On `pagerendered`, ensure `div.pp-annot-layer` exists in the page div (pdf.js `reset()` removes unknown children), then draw that page's annotations.
  - Each rect is a `div.pp-annot` positioned with CSS custom properties (`--pp-l/--pp-t/--pp-w/--pp-h` in %, `--pp-c` color), plus a kind class.
  - The layer has `pointer-events: none`, so text selection keeps working. Note icons have `pointer-events: auto`.
  - Highlights use `mix-blend-mode: multiply`, or `screen` when `.pp-dark` is set.
- Selection:
  - On `pointerup` in the container, a non-collapsed selection inside text layers shows `div.pp-selection-bar` near the end of the selection.
  - The bar has 5 color swatches (click → highlight), an underline button and a comment button (highlight, then open the editor).
  - A selection that spans pages makes one annotation per page. Quote text comes from the selection clipped to each page's text layer, with whitespace collapsed.
- Commands, available when a PaperView with a selection is active: `highlight-selection`, `underline-selection`.
- [ ] Unit: settings defaults/merge for the new fields (RED → GREEN).
- [ ] CLI verification on 1706.03762:
  - Select a range in the page 1 text layer via eval, then call `controller.createFromSelection("highlight", color)`. Expect a file `Papers/_data/1706.03762/annotations.<device>.md` holding the callout with the quote.
  - Zoom to 200%: the layer still sits on the same words (compare rect center against the text span center, within 2px).
  - Screenshot.
- [ ] Commit `feat: create highlights and underlines from text selection`

### Task 6: Editing, sticky notes, undo

**Files:** Create `src/annotations/editor.ts`, `src/annotations/undo.ts`, `tests/undo.test.ts`. Modify the controller, toolbar (a "note" tool button), CSS and strings.

**Behavior:**
- Clicking a page (not a link, no selection, no drag) hit-tests at the click point. A hit opens the editor popover with:
  - the quote;
  - a comment textarea (saves on input after 500 ms, and on close);
  - palette swatches;
  - a highlight/underline switch;
  - "Copy link" (`[[path#page=p&ann=id|p.p]]`);
  - "Delete".
- The note tool (toolbar toggle, `sticky-note` icon): the next click on a page creates a note there and opens the editor. Esc cancels the tool.
- `UndoStack`:
  - Entries are `{ before: Annotation | null; after: Annotation | null }`.
  - `undo` re-puts `before` (or removes `after` when there is no `before`); `redo` re-puts `after`.
  - Capacity 100. Any new edit clears the redo entries.
  - Edits are recorded when an annotation is created, edited or deleted.
  - Mod+Z and Mod+Shift+Z on the view's scope.
- [ ] Unit: UndoStack create/edit/delete sequences and capacity (RED → GREEN).
- [ ] CLI verification: edit a comment through the controller API, check that the file updated; delete → tombstone; undo → back again; place a note via the tool and screenshot the editor.
- [ ] Commit `feat: edit, delete and undo annotations; sticky notes`

### Task 7: Deep links, paper note and the annotations code block

**Files:**
- Create `src/annotations/summary.ts` (pure `annotationsToMarkdown`), `src/annotations/codeBlock.ts`, `src/library/paperNote.ts`, `tests/summary.test.ts`.
- Modify PaperView (`ann=` subpath) and main.ts (code block processor, commands).

**Behavior:**
- `#page=P&ann=ID`: once annotations load, scroll so the annotation sits 1/3 down the viewport, then flash it (`pp-flash` class for 1.2 s).
- `findPaperNote(app, key)`: the first markdown file whose frontmatter has `pp-key === key`.
- `ensurePaperNote(app, settings, key, pdf, title)`: creates `<notesFolder>/<sanitized title>.md` with:
  - frontmatter `pp-key`, `title`, `pdf: "[[path]]"`, `tags: [paper]`, `status: reading`, `added: YYYY-MM-DD`;
  - body `## Annotations\n\n```paper-plus\nannotations\n```\n`.
  - On a name clash, ` 2`, ` 3` … is appended; an existing file is never overwritten.
  - Called on the first annotation for a paper that has no note.
- Code block `paper-plus` with the line `annotations`:
  - Uses the note's `pp-key`, or a `key: X` line.
  - Renders the merged live annotations grouped by page: color bar, quote, comment and a `p.N` link that opens the PDF at the annotation.
  - Re-renders when the store changes (registered on the `MarkdownRenderChild`).
  - Empty states: "No annotations yet." and "This note has no pp-key."
- Commands:
  - `copy-annotations-markdown` (PaperView or paper note) puts `annotationsToMarkdown` on the clipboard.
  - `open-paper-note` (PaperView) opens the note, creating it if missing.
- [ ] Unit: `annotationsToMarkdown`, which is what the copy command produces: grouping, quote and comment formatting, link format, the empty list (RED → GREEN).
- [ ] CLI verification:
  - `openLinkText('1706.03762.pdf#page=1&ann=<id>')` lands on the page with the flash class.
  - The note exists with `pp-key`; reading view renders the block.
  - Clicking `p.1` opens the PDF.
- [ ] Commit `feat: paper note, annotations code block and annotation deep links`

### Task 8: Live merge across devices, docs

**Files:** Modify the controller (watch vault create/modify/delete/rename under the paper's data folder → `store.reloadFrom` → redraw), README, `tests/recordStore.test.ts` (rename/delete of a peer file).

- [ ] Unit: deleting a peer's file removes its records unless our own file has newer versions of them.
- [ ] CLI verification:
  - With the paper open, write a fake peer file `annotations.ipad-beef.md` (one highlight) through the vault API. The open view draws it within 1 s, and the note block lists it.
  - Write a conflict copy. Its records appear.
- [ ] README: annotations section, data layout, and the graph filter `-path:Papers/_data`.
- [ ] Commit `feat: live merge of annotations from other devices`
