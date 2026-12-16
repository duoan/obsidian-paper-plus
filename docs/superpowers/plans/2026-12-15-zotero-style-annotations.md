# Zotero-style annotation tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Paper+'s reader Zotero's annotation tools (highlight, underline, note, text, area, draw) with per-tool colors, an annotation list in the sidebar that drags into notes, and export of the new kinds.

**Architecture:** One tool state per reader view (`ToolState`) replaces the separate note-tool flag and ink tool; the
toolbar, ink input and annotation controller all read it. Text and area are new `Annotation` kinds in the existing
per-device log files; area images are PNGs in the paper's hidden data folder. The left sidebar gains an Annotations
tab beside the Outline.

**Tech Stack:** TypeScript, Obsidian API, pdfjs-dist (legacy build), @cantoo/pdf-lib, vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-zotero-style-annotations-design.md`

## Global Constraints

- Branch `remove-ai`; one commit per task, message ends `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Obsidian public API only; must run on iPad (no Node APIs). Every new `pp-bar-button`-style button keeps `padding: 0` on mobile.
- Palette (8, in order): `#ffd400` yellow, `#ff6666` red, `#5fb236` green, `#2ea8e5` blue, `#a28ae5` purple, `#e56eee` magenta, `#f19837` orange, `#aaaaaa` gray.
- Default tool colors (palette index): highlight 0, underline 1, note 0, text 1, area 3; pen 3 and highlighter 0 stay.
- Text sizes (PDF points) for size index 0–2: 10, 14, 20; default index 1.
- Area images: `<dataFolder>/<paperKey>/images/<id>.png`, rendered at 200/72 scale, longest side capped at 3000 px, original colors.
- Fingers scroll and zoom; drags that make annotations (highlight, underline, area, draw) take mouse or Pencil; taps (note, text) take any pointer.
- UI copy in English, in `src/strings.ts`.
- Test command: `npm test`; also `npx tsc --noEmit` and `npm run lint` clean before each commit.
- Try things in the Personal vault only with `PP_VAULT="/Users/duoan/Library/Mobile Documents/iCloud~md~obsidian/Documents/Personal" npm run deploy:mobile`; undo test annotations afterwards.

## Review Focus

- A text box left empty (placed then tapped away, or its text deleted) is removed, not kept as an invisible annotation — Task 4 test `textBoxIsEmpty`.
- A click or tiny drag with the area tool makes no area (below 4 PDF points a side) — Task 5 test `areaFromPoints`.
- Settings saved by 1.1.0 (5 colors, no tool colors) load with the 3 new colors and default tool colors; saved palette edits survive — Task 1 test.
- Exporting a text box with non-Latin text (Chinese) doesn't throw and keeps the text in /Contents — Task 7 test.
- A highlight-tool drag that covers no text makes nothing, and one across two pages makes one annotation per page (existing `selectionByPage`) — checked by hand in Task 3; no DOM in vitest.

---

### Task 1: Eight colors and per-tool color settings

**Files:**
- Modify: `src/settings.ts`, `src/annotations/colors.ts`
- Test: `tests/settings.test.ts`, `tests/colors.test.ts` (new)

**Interfaces:**
- Produces: `type AnnotationTool = "highlight" | "underline" | "note" | "text" | "area"`; `type DrawTool = "pen" | "highlighter" | "eraser" | "laser"`; settings fields `toolColors: Record<AnnotationTool, number>`, `textSize: number`, `selectionKind: "highlight" | "underline"`, `drawTool: DrawTool`; `TEXT_SIZES = [10, 14, 20]`; `DEFAULT_PALETTE` of 8.

- [ ] **Step 1: Failing tests** — `mergeSettings({ palette: [5 saved colors with a name on #ff6666] })` returns 8 colors, the first 5 as saved, then `#e56eee`, `#f19837`, `#aaaaaa`; `mergeSettings({})` has `toolColors` `{highlight:0, underline:1, note:0, text:1, area:3}`, `textSize:1`, `selectionKind:"highlight"`, `drawTool:"pen"`; out-of-range `toolColors.text: 9` falls back to 1; `colorName("#e56eee", palette)` is `"magenta"`, `"#f19837"` `"orange"`, `"#aaaaaa"` `"gray"`.
- [ ] **Step 2:** `npm test -- settings colors` — FAIL (palette length 5, fields undefined).
- [ ] **Step 3:** Implement in `settings.ts` (validators like `inkChoice`), add the three words to `colors.ts`.
- [ ] **Step 4:** `npm test` — PASS.
- [ ] **Step 5:** Commit `feat: Zotero's eight colors, and a color per tool`.

### Task 2: One tool state, Zotero's toolbar, color and draw menus

**Files:**
- Create: `src/reader/tools.ts`, `src/reader/toolMenus.ts`
- Modify: `src/reader/toolbar.ts`, `src/ink/input.ts`, `src/annotations/controller.ts`, `src/reader/PaperView.ts`, `src/strings.ts`, `src/styles/index.css`, `src/main.ts` (register color icons)
- Test: `tests/tools.test.ts` (new), `tests/inkInput.test.ts`

**Interfaces:**
- Consumes: Task 1 types and settings.
- Produces:
  - `type ReaderTool = AnnotationTool | DrawTool`
  - `class ToolState { active: ReaderTool | null; set(tool: ReaderTool | null): void; toggle(tool: ReaderTool): void; onChange(cb: (tool: ReaderTool | null) => void): () => void }` on `PaperView.tools`.
  - `isDrawTool(t): t is DrawTool`, `toolColorKey(t: ReaderTool | null): AnnotationTool | "pen" | "highlighter" | null` (null for none/eraser/laser), `toolColor(settings, t): string | null`, `setToolColor(settings, t, index): void`.
  - `registerColorIcons(palette)` → icons `pp-color-<i>`; `showColorMenu(view, button)`; `showDrawMenu(view, button)`.
  - `InkTools.tool` becomes a getter over `view.tools.active` when it's a draw tool; `AnnotationController.noteTool`/`setNoteTool` are removed in favour of `view.tools`.

- [ ] **Step 1: Failing tests** — `toolColorKey("eraser") === null`, `toolColorKey(null) === null`, `toolColorKey("pen") === "pen"`, `toolColorKey("area") === "area"`; `toolColor(settings, "underline") === "#ff6666"` on defaults; `setToolColor(s, "pen", 5)` sets `s.ink.pen.color` to 5 and `setToolColor(s, "text", 6)` sets `s.toolColors.text`; `ToolState.toggle("note")` twice ends at null and calls listeners with `"note"` then `null`.
- [ ] **Step 2:** `npm test -- tools` — FAIL (module missing).
- [ ] **Step 3:** Implement `tools.ts`. Toolbar order: back/forward | page | zoom out/in/fit width (zoom in/out hidden under `.is-mobile`, pinch does it) | search, sidebar (was outline), page color | Highlight (`highlighter`), Underline (`underline`), Note (`sticky-note`), Text (`type`), Area (`square-dashed`), Draw (icon of `settings.drawTool`: `pen-line`/`highlighter`/`eraser`/`pp-laser-pointer`) + chevron (`chevron-down`) | color button (a 16px dot in the active tool's color, disabled when `toolColorKey` is null). The Draw button toggles `settings.drawTool`. Draw menu: Pen, Highlighter, Eraser, Laser pointer (checked = current), separator, Thin/Medium/Thick for pen and highlighter. Color menu: the 8 colors (icon `pp-color-<i>`, title = `colorName`, checked = current), and for the text tool a separator plus Small/Medium/Large text. Remove the ink bar row. Container classes: `pp-tool-ink` for draw tools as now; `pp-tool-<tool>` for annotation tools (`pp-tool-note` keeps its crosshair).
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit`, `npm run lint` — PASS. Deploy to Personal; check the toolbar order, that each tool toggles, Escape turns off, the color dot follows the tool, draw menu switches tools, pen still draws.
- [ ] **Step 5:** Commit `feat: Zotero's toolbar: one tool at a time, a color button and a draw menu`.

### Task 3: Highlight and Underline tools; underline in every color

**Files:**
- Create: `src/annotations/textTool.ts`
- Modify: `src/annotations/selection.ts`, `src/annotations/controller.ts`, `src/styles/index.css`, `src/strings.ts`
- Test: `tests/textTool.test.ts` (new)

**Interfaces:**
- Consumes: `view.tools`, `toolColor`, `selectionByPage`, `AnnotationController.createFromSelection(kind, color)`.
- Produces: `class TextTool` (attached by `AnnotationController`): with `highlight`/`underline` active, a mouse drag uses the native selection and, on pointerup with a non-empty selection inside the view, creates the annotation in the tool's color and clears the selection; a Pencil (`pointerType === "pen"`) drag is captured (no pan, see `blocksNativePan`) and builds the selection itself with `document.caretRangeFromPoint` from the down point to the current point (points that hit no text node keep the last good one), then does the same on pointerup. `orderedBoundary(a, b)` returns the earlier/later `{node, offset}` pair by `Node.compareDocumentPosition`. Selection bar: a kind toggle (highlighter / underline icon, `settings.selectionKind`, saved on change) before the 8 swatches; a swatch makes that kind in that color; comment and copy-text buttons after.
- [ ] **Step 1: Failing test** — `blocksNativePan(["stylus"], true, false)` stays true and `blocksNativePan(["direct"], true, false)` false (unchanged contract, now fed by any tool, not only ink); `selectionKindLabel("underline")` returns `S.underline`. (DOM selection behaviour is checked by hand: no DOM in vitest.)
- [ ] **Step 2:** `npm test -- textTool inkInput` — FAIL.
- [ ] **Step 3:** Implement; with a text tool on, pdf.js link and Paper+ note layers ignore the pointer (`pointer-events: none`, like `pp-tool-ink`) so drags start on text.
- [ ] **Step 4:** `npm test`, tsc, lint — PASS. In Personal: with Highlight on, a mouse drag over two lines highlights them in yellow at once; Underline in red; a drag over blank margin makes nothing; without a tool, the bar's toggle makes a green underline.
- [ ] **Step 5:** Commit `feat: highlight and underline tools, and underlines in every color`.

### Task 4: Text on the page

**Files:**
- Create: `src/annotations/textBox.ts`
- Modify: `src/annotations/model.ts`, `codec.ts`, `layer.ts`, `controller.ts`, `editor.ts`, `summary.ts`, `src/strings.ts`, `src/styles/index.css`
- Test: `tests/codec.test.ts`, `tests/summary.test.ts`, `tests/textBox.test.ts` (new)

**Interfaces:**
- Produces: `AnnotationKind` adds `"text"`; `Annotation.fontSize?: number`; `textBoxRect(x: number, y: number, fontSize: number): PdfRect` (top-left at the tap, width 200, height `fontSize * 1.4`); `textBoxIsEmpty(text: string | undefined): boolean` (true for undefined or whitespace only); `class TextBoxEditor` (inline `contenteditable` on the page element, a floating bar with the 8 colors, S/M/L, delete; a grip at the top-left moves the box with any pointer; on blur: empty → delete as part of the creating undo step, else save `comment` and the measured height `offsetHeight / --total-scale-factor`).
- [ ] **Step 1: Failing tests** — codec round trip keeps `kind:"text"`, `fontSize:14`, `comment:"多行\ntext"`; a record with `fontSize: "x"` decodes without `fontSize`; the callout for a text record is `> [!pp-text|red] [[...|p.2]]` then the text lines; `annotationsToMarkdown` renders a text record as `- **Text:** <first line> <link>` with further lines as sub-items; `textBoxRect(100, 700, 14)` equals `[100, 680.4, 300, 700]`; `textBoxIsEmpty("  \n")` true, `textBoxIsEmpty("a")` false.
- [ ] **Step 2:** `npm test -- codec summary textBox` — FAIL.
- [ ] **Step 3:** Implement. Layer draws a text record as a positioned div: `font-size: calc(var(--total-scale-factor) * <fontSize>px)`, `color: var(--pp-c)`, `white-space: pre-wrap`, width from the rect, height auto. With the Text tool on, a tap or click on a page places a box (`textSize` → `TEXT_SIZES`) and starts editing with the keyboard up; without a tool, tapping a text box edits it. Undo covers create, edit, move, delete.
- [ ] **Step 4:** `npm test`, tsc, lint — PASS. In Personal: place, type Chinese and English, move, recolor, resize S/M/L, zoom (text scales with the page), tap away on an empty box (gone), undo/redo.
- [ ] **Step 5:** Commit `feat: text boxes written on the page`.

### Task 5: Area annotations with an image

**Files:**
- Create: `src/annotations/areaTool.ts`, `src/annotations/areaImage.ts`
- Modify: `model.ts`, `codec.ts`, `layer.ts`, `controller.ts`, `editor.ts`, `summary.ts`, `src/annotations/codeBlock.ts`, `src/store/paperStores.ts` (image path), `src/strings.ts`, `src/styles/index.css`
- Test: `tests/areaImage.test.ts` (new), `tests/codec.test.ts`, `tests/summary.test.ts`

**Interfaces:**
- Produces: `AnnotationKind` adds `"image"`; `areaFromPoints(a: [number, number], b: [number, number]): PdfRect | null` (normalized, null when a side < 4); `imagePath(dataFolder: string, paperKey: string, id: string): string`; `areaRender(rect: PdfRect, viewBox: number[]): { scale: number; width: number; height: number; offsetX: number; offsetY: number }` (scale 200/72, reduced so the longer side ≤ 3000 px; offsets for `page.getViewport({ scale, offsetX, offsetY })` so the area starts at the canvas origin); `renderAreaPng(doc, page, rect): Promise<ArrayBuffer>`; `AnnotationController.ensureAreaImage(a)` writes the PNG when missing (on create, on undo/redo put, and on open for this device's own records); deleting an area trashes its PNG with `fileManager.trashFile`.
- Summary/callout entries embed `![[<imagePath>]]`; `SummaryContext` gains `image: (a: Annotation) => string`.
- [ ] **Step 1: Failing tests** — `areaFromPoints([300, 500], [100, 700])` → `[100, 500, 300, 700]`; `areaFromPoints([100, 100], [102, 300])` → null; `imagePath("Papers/_data", "1706.03762", "k3j2")` → `"Papers/_data/1706.03762/images/k3j2.png"`; `areaRender([100, 500, 300, 700], [0, 0, 612, 792])` → scale 200/72, width/height `Math.ceil(200 * 200/72)`, offsetX `-100 * scale`, offsetY `-(792 - 700) * scale`; a 600×780 pt area's scale is reduced so `max(width, height) ≤ 3000`; codec callout for an image record contains `> ![[Papers/_data/k/images/i1.png]]`; summary renders `- ![[...png]] <link>` then comment sub-items.
- [ ] **Step 2:** `npm test -- areaImage codec summary` — FAIL.
- [ ] **Step 3:** Implement. With Area on, a mouse or Pencil drag on a page draws a dashed live rectangle; on release `areaFromPoints` → store put → `ensureAreaImage` → editor opens for a comment. Drawn as a 2px frame in its color; click opens the editor (colors, comment, copy link, delete; no highlight/underline toggle).
- [ ] **Step 4:** `npm test`, tsc, lint — PASS. In Personal: draw an area around the Transformer figure; the PNG appears under the hidden data folder in original colors (also on sepia/dark pages); the paper note's summary shows the image; delete → PNG in trash; undo → PNG back.
- [ ] **Step 5:** Commit `feat: area annotations, saved as images`.

### Task 6: Annotation list in the sidebar, dragged into notes

**Files:**
- Create: `src/reader/annotationList.ts`, `src/annotations/single.ts`
- Modify: `src/reader/toolbar.ts`, `src/reader/PaperView.ts`, `src/reader/outline.ts` (render into a tab), `src/strings.ts`, `src/styles/index.css`
- Test: `tests/annotationList.test.ts` (new), `tests/single.test.ts` (new)

**Interfaces:**
- Consumes: `AnnotationController` (`all`, `focus`, `update`, `delete`, `linkTo`, `store.onChange`), `imagePath`.
- Produces: `filterAnnotations(list: Annotation[], f: { query: string; colors: Set<string>; kinds: Set<AnnotationKind> }): Annotation[]` (empty sets mean all; query matches quote and comment, case-insensitive; result in reading order); `annotationToMarkdown(a: Annotation, ctx: { link: string; image?: string }): string`:
  - highlight/underline: `> [!quote] <link>\n> <quote lines>` then a blank line and the comment if any
  - note/text: `<comment> <link>`
  - image: `![[<image>]]\n<link>` then the comment
- Sidebar: tabs Annotations | Outline (Annotations default); search input; color dots and kind icons as toggles; cards (color bar, kind icon, `p.N`, quote/text/thumbnail, comment); click → `focus(id)`; "…" button and `contextmenu` → Menu with colors, highlight⇄underline (for those kinds), Edit comment (opens the editor on the page), Copy link, Copy as markdown, Delete. Cards are `draggable` and set `text/plain` to `annotationToMarkdown` with the vault link from `fileManager.generateMarkdownLink`. Re-renders on store changes (debounced 100 ms).
- [ ] **Step 1: Failing tests** — filter by query "attention" matches a highlight whose comment has "Attention" and not one without; colors `{#ff6666}` keeps only red; kinds `{"image"}` keeps only areas; `annotationToMarkdown` exact strings for each kind (multi-line quote prefixed `> ` on every line).
- [ ] **Step 2:** `npm test -- annotationList single` — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, tsc, lint — PASS. In Personal: list shows all kinds; search, filters, jump and flash; menu actions; drag a card into a scratch note in a split pane → callout with working link (delete the scratch note after).
- [ ] **Step 5:** Commit `feat: the annotation list, dragged into any note`.

### Task 7: Export text boxes and areas; docs

**Files:**
- Modify: `src/export/pdf.ts`, `src/export/appearance.ts`, `README.md`, `docs/ipad-checklist.md`
- Test: `tests/exportPdf.test.ts`, `tests/appearance.test.ts`

**Interfaces:**
- Produces: `squareStream(rect: PdfRect, rgb: Rgb, width: number): string`; FreeText dict with `/Contents` (text), `/DA` (`/Helv <fontSize> Tf <r g b> rg`), `/Rect`, and an appearance stream only when the text is WinAnsi-encodable (otherwise readers build it from `/DA`).
- [ ] **Step 1: Failing tests** — exporting a text record `"注意 this"` and an image record yields pdf.js subtypes including `FreeText` and `Square`, the FreeText contents read back as `"注意 this"`, and the Square rect equals the area; `squareStream` draws a stroked rectangle inset by half the width.
- [ ] **Step 2:** `npm test -- exportPdf appearance` — FAIL.
- [ ] **Step 3:** Implement. README: replace the annotation/ink sections with the Zotero-style tools, per-tool colors, the annotation list and drag into notes. iPad checklist: rewrite the Touch/Ink steps for the new toolbar (tools, color button, Pencil highlight/underline/area, text box with keyboard, list and copy as markdown).
- [ ] **Step 4:** `npm test`, tsc, lint, `npm run build` — PASS.
- [ ] **Step 5:** Commit `feat: export text boxes and areas; docs for the new tools`.

### Task 8: Check in Obsidian, review, clean up

- [ ] Deploy to Personal; walk every tool on the Mac and in iPad emulation (`body.is-mobile.is-tablet` for button sizes); `dev:errors` empty.
- [ ] Fresh reviewer on the branch diff since `8743bb3` with this plan, the spec and the Review Focus.
- [ ] Fix Critical/Important findings test-first; commit each.
- [ ] Remove the test annotations, PNGs and scratch notes made in Personal; leave the user's page color as they set it.
