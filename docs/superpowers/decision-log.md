# Paper Plus decision log

Every judgment call made while building P0–P6 without stopping to ask ("Ruling:"), and every review finding left for later ("minor (deferred)"), copied verbatim from the per-phase ledgers. Each ruling ends with what it costs if it was the wrong call. 这份记录是英文原文；中文摘要见对话里的最终报告。


## P0–P1 reader

Plan: `docs/superpowers/plans/2026-12-09-p0-p1-reader.md`


### Rulings (61)

- - T3→T8: T3 builds PDFLinkService; T8 swaps in CitationLinkService. Ruling: T3 creates link service through a `createLinkService()` hook on PaperView so T8 can swap it without rewiring — cost if wrong: small refactor in T8.
- - T4→T8: view.jumpTo() calls linkService.goToDestination, which in T8 would re-enter citation hook (popover "Go to reference" would open browser / double-push history). Ruling: CitationLinkService exposes `goToDestinationDirect(dest)` (plain super path); PaperView.jumpTo uses it when available — cost if wrong: jump-to-reference opens browser instead of jumping.
- - Task 1: Ruling: settings tab lives in its own file src/settingsTab.ts (brief lists only main.ts) — keeps main.ts small — cost if wrong: none.
- - Task 1: Ruling: `declare settings` in PaperPlusPlugin, because obsidian 1.14.4 Plugin has `settings?: unknown` (TS2612 otherwise) — cost if wrong: none.
- - Task 1: Ruling: obsidian://open?path= did not register the new vault; registered it via File > Open Vault (computer-use) instead of stopping — cost if wrong: none, one-time.
- - Task 1: Ruling: CLI `eval code=` takes an expression; `return ...` is "Illegal return statement". All later eval checks use bare expressions — cost if wrong: none.
- - Task 1: Ruling: eslint warning obsidianmd/settings-tab/prefer-setting-definitions left as warning (declarative settings API deferred to P5 polish) — cost if wrong: settings not in Obsidian settings search.
- - Task 2: Ruling: setUpWorker also sets GlobalWorkerOptions.workerSrc = the worker blob URL, so pdf.js's own main-thread fallback can import it if the module Worker fails — cost if wrong: none.
- - Task 2: Ruling: build-css flattens CSS nesting with esbuild target chrome100/safari15 before prefixing (pdf_viewer.css uses nesting); `light-dark()` survives (needs Safari 17.5) — cost if wrong: some pdf.js widget colors off on iOS 17.4 only.
- - Task 2: Ruling: added `build:dev` / `deploy:dev` (one-shot dev build, no sourcemap); debugGetPdfjs only exists in dev builds and `deploy` ships production — cost if wrong: none.
- - Task 2: Ruling: withGlobalRestored defaults to `window` (lint rule obsidianmd/no-global-this; same object as globalThis in Obsidian's main window) — cost if wrong: none.
- - Task 3: Ruling: Step 7 (download arXiv 1706.03762 / 2401.04088) waits for the user's consent. Verified instead with a synthetic 6-page PDF from new scripts/make-sample-pdf.mjs (cite.* named-dest links, section link, URI link, raster image, vector box, outline, References page). Real-paper checks rerun once consent arrives — cost if wrong: real LaTeX output (embedded fonts, hyperref dests) not exercised yet.
- - Task 3: Ruling: VIEW_TYPE lives in src/reader/viewType.ts and is re-exported from PaperView, so redirect.ts (and its test) don't load pdf.js — cost if wrong: none.
- - Task 3: Ruling: the default-viewer bypass is consumed only by a `pdf` view state, so an unrelated setViewState can't eat it — cost if wrong: none.
- - Task 3: Ruling: pdf.js 6.5 moved enableHWA to getDocument (passed false there) and removed isEvalSupported; teardown uses loadingTask.destroy() (no PDFDocumentProxy.destroy in 6.5) — cost if wrong: none.
- - Task 3: Ruling: file-menu items open in the menu's leaf, else getLeaf(false) — cost if wrong: opens in the current tab instead of a new one.
- - Task 4: Ruling: history.push lives in a wrapper around linkService.goToDestination (covers in-PDF internal links, outline clicks and jumpTo); typing a page number pushes too — cost if wrong: none.
- - Task 4: Ruling: currentLocation() is computed from page geometry (new src/reader/location.ts, tests/location.test.ts), because pdf.js updates currentPageNumber in an animation frame and Back returned to the wrong page — cost if wrong: none.
- - Task 4: Ruling: PDFFindController has no `matchesCount` getter in 6.5; Step 5.1 verified with pageMatches and the `updatefindmatchescount` event (which the toolbar uses) — cost if wrong: none.
- - Task 4: Ruling: onload rebuilds our tabs that are stuck on Obsidian's placeholder view after a disable/enable, going through an "empty" view state because a same-type setViewState doesn't recreate the view — cost if wrong: an extra re-render of open PDF tabs on enable.
- - Task 5: Ruling: "saturation < 0.15" is implemented as chroma (max−min)/255 < 0.15, so near-white paper tints and anti-aliased text take the gray path instead of HSL's unstable saturation near white — cost if wrong: faint-colour pixels recoloured slightly differently.
- - Task 5: Ruling: imageRectsFromCoords uses a 1e-6 epsilon before floor/ceil (p1+p2−p0 float noise grew the box by a pixel) — cost if wrong: none.
- - Task 5: Ruling: theme colours are normalised through a canvas fillStyle when they aren't plain rgb()/hex (themes use hsl()/color-mix()); parseCssColor also accepts rgba() and space syntax — cost if wrong: falls back to #1e1e1e / #dcdcdc.
- - Task 5: Ruling: dark canvases stay `visibility: hidden` until recoloured (`pp-remapped`), page background uses --background-primary, so pages never flash white — cost if wrong: a blank page for one render on zoom.
- - Task 5: Ruling: settings dropdown and the toolbar toggle call plugin.refreshDarkMode()/view.dark.refresh(); refresh() uses pdfViewer.refresh(), verified to re-render — cost if wrong: none.
- - Task 5: Ruling: remap stays on the main thread — measured 116–120 ms for a 2520×3262 page on this Mac (spec left main thread vs worker to measurement). Re-measure on iPad in the P1 checklist — cost if wrong: scroll jank on iPad.
- - Task 6: Ruling: old-style arXiv ids (hep-th/9901001) are only taken when the entry mentions arXiv, so arbitrary "word/1234567" URL paths don't match — cost if wrong: an old id cited without any arXiv mention is missed (falls through to S2/Crossref).
- - Task 6: Ruling: a trailing ")" is stripped from DOIs/URLs only when unbalanced, so DOIs like 10.1016/S0140-6736(20)30183-5 survive — cost if wrong: none.
- - Task 6: Ruling: a line ending in "-" followed by an uppercase start keeps the hyphen and joins without a space (BERT-Large); lowercase start de-hyphenates per plan — cost if wrong: a rare "Pre-" + "Training" kept hyphenated, which is usually right.
- - Task 6: Ruling: identifyPaper takes the basename of a path and, after the metadata DOI, accepts a DOI printed on page 1 — cost if wrong: none.
- - Task 6: Ruling: in-line item joining inserts a space when the gap exceeds 0.1×font height and neither side has whitespace (plan left joining open) — cost if wrong: occasional merged/split words in popover text.
- - Task 7: Ruling: the S2 paper id goes into the path through encodeURI, not encodeURIComponent, so "ARXIV:"/"DOI:" and DOI slashes stay literal as in S2's docs (test asserts the path) — cost if wrong: DOIs with exotic characters 404 → S2 step skipped, Crossref/Scholar still answer.
- - Task 7: Ruling: obsidianHttp reads res.json inside try/catch (requestUrl's json getter throws on HTML error pages) and returns json null — cost if wrong: none.
- - Task 7: Ruling: fetchReferences drops rows whose citedPaper or title is null (S2 returns these for unresolved references) — cost if wrong: none.
- - Task 7: Ruling: chooseUrl only returns http(s) URLs; the Crossref query is capped at 500 characters — cost if wrong: none.
- - Task 7: Ruling: with no paper id (identifyPaper → null) the resolver skips S2 and goes straight to Crossref — cost if wrong: none (S2 needs an id).
- - Task 8: Ruling: settings store `s2ApiKeySecret` — the *name* of a secret in Obsidian's secret storage, chosen with SecretComponent — instead of a fixed S2_SECRET_ID; the key itself stays in the device keychain, only the name syncs via data.json — cost if wrong: none (on a second device the user creates a secret with the same name).
- - Task 8: Ruling: createCitationLinkService returns a constructor typed as `new (options) => CitationLinkService` (adds goToDestinationDirect, per pre-flight ruling) rather than `typeof PDFLinkService` — cost if wrong: none.
- - Task 8: Ruling: history push moved from the goToDestination wrapper into PaperView.jumpTo; every jump (link "jump" route, outline, Go to reference) goes through jumpTo → goToDestinationDirect — cost if wrong: none.
- - Task 8: Ruling: CitationController and CitationPopover are created in PaperView.onload (not the constructor) so their document-level listeners can't outlive a view that is never loaded; the link hook falls back to jumpTo when they don't exist yet — cost if wrong: none.
- - Task 8: Ruling: hover uses delegated `mouseover`/`mouseout` on the container (mouseenter doesn't bubble); the card hides 300 ms after leaving link and card, and a long-press suppresses the following click — cost if wrong: none.
- - Task 8: Ruling: modifiers are captured from both pointerdown and click (capture phase) within 500 ms — cost if wrong: none.
- - Task 8: Ruling: a "Looking up the cited paper…" notice appears when resolution takes over 600 ms — cost if wrong: none.
- - Task 8: Ruling: destPoint() (tested) reads the target point per destination type (XYZ/FitH/FitBH/FitV/FitBV/FitR); pdf.js hrefs are escape()d, so destFromHref falls back to Latin-1 decoding — cost if wrong: none.
- - Task 8: Ruling: Step 6.7 (clicking an https link with computer-use) not performed — computer-use must not click web links. Verified instead that external links carry target=_blank rel="noopener noreferrer nofollow", the same as Obsidian's own external links, which Obsidian opens in the system browser — cost if wrong: an external link opens inside Obsidian; re-check by hand.
- - Task 9: Ruling: the iPad checklist (Step 2) and the dev:mobile toolbar screenshot (Step 3) move to the final iPad adaptation phase, per the user's instruction of 2026-12-10 ("iPad的功能往后放放，我们最后做适配"); that phase writes one checklist covering all phases — cost if wrong: iPad issues surface later.
- - Task 9: Ruling: README describes P1 now and is extended as each later phase lands — cost if wrong: none.
- - Final: Ruling: 2401.04088's appendix (pp.12–13) is figures with no heading, so an explicit destination there would still count as a citation — its links are all named (fast path), and with no heading there is nothing reliable to end the region on — cost if wrong: a rare explicit-destination figure link after headingless back matter opens the browser instead of jumping.
- - Final: Ruling: re-graded Minor 4 (MAX_LINES 6) to Important — this user reads LLM papers whose reference author lists often run 6+ lines, which loses the title and every identifier; now 14. Test "an entry never runs past 14 lines" RED→GREEN, suite 110/110. CLI: all 75 cite.* entries in both samples contain a year (none truncated) — cost if wrong: an entry may absorb a following line in styles with no separator.
- - Final: Ruling: re-graded Minor 9 (`?? match.url` bypasses the http(s) guard) to Important — an S2-supplied non-http URL would reach window.open; removed (chooseUrl already guards S2 page URLs). Test "an S2 page URL that isn't http(s) is never opened" RED→GREEN — cost if wrong: none.
- - Final: Ruling: tests/setup.ts aliases window to the global object in vitest's node environment, so code using window timers (required by the Obsidian lint rules) runs in tests without injected timers — cost if wrong: a test could pass that relies on another window property; none do.
- - Final: Ruling: re-graded Minor 11 (reading position not saved; Cmd/Ctrl-F does nothing) to Important — a reader losing their page on every restart is a daily annoyance. getState() saves the page, setState() restores it, the layout save is requested on page change; Mod+F opens the search bar. Test "pageFromState…" RED→GREEN, suite 121/121. CLI: getState().page 7; setState page 3 → 3; after app:reload the active tab reopens on page 6; ⌘F opens and focuses search; dev:errors empty — cost if wrong: none.
- - Final: Ruling: missing iPad checklist and dev:mobile screenshot — the user deferred all iPad work to a final adaptation phase; it stays there — cost if wrong: none.
- - Final: Ruling: hover triggers S2/Crossref requests — the spec asks for resolved title/authors/abstract in the card, which needs a lookup; only reference text and the paper id are sent — cost if wrong: none.
- - Final: Ruling: maxCanvasPixels 8.4M on mobile and main-thread remap cost — measured in the iPad phase — cost if wrong: slower page renders on iPad until then.
- - Final: Ruling: the redirect covers every PDF, not only papers — a reader that opens all PDFs is what the user asked for (dark mode, annotations everywhere); the file menu offers Obsidian's viewer — cost if wrong: none.
- - Final: Ruling: popout windows (listeners on activeDocument) — not in the spec; reading in a popout still works, only some hover/selection affordances may not — cost if wrong: cosmetic.
- - Final: Ruling: pdf.js Apache-2.0 notice — belongs with the release (P5 LICENSE/NOTICE work) — cost if wrong: none before publishing.
- - Final: Ruling: CSS prefixer flattening RTL selectors — Obsidian UI here is LTR and the plugin is English-only — cost if wrong: cosmetic in RTL locales.
- - Final: Ruling: same-file deep links don't push history; the search query survives file switches — cosmetic — cost if wrong: none.
- - Final: Ruling: package-lock.json and fixture contents beyond the tests — nothing to act on — cost if wrong: none.

### Deferred minors (9)

- - Final: minor (deferred): line-break hyphen joins ("Pre-" + "training" → "Pretraining") can sink a title match below 0.85; make titleContainment hyphen-tolerant.
- - Final: minor (deferred): FitH/XYZ destinations with no left coordinate pick the left column in two-column reference lists; choose the nearest column.
- - Final: minor (deferred): References headings more than 15 pages from the end are never found (fails safe: links jump).
- - Final: minor (deferred): same PDF open in two panes — toggling original colours refreshes only one; call plugin.refreshDarkMode().
- - Final: minor (deferred): pdf.js worker and blob URL are never released on plugin unload; add disposePdfjs().
- - Final: minor (deferred): citation actions in flight aren't tied to the click/document (double-click opens two tabs; a file switch mid-lookup can still open/jump).
- - Final: minor (deferred): possible unhandled rejections in toolbar getOutline on a destroyed document and jumpTo racing destruction.
- - Final: minor (deferred): no cMapUrl/standardFontDataUrl/wasmUrl, so JBIG2/JPX images and non-embedded CJK fonts don't render.
- - Final: minor (deferred): silent failures — a non-configurable global or a module worker failing asynchronously gives no clear message; add a load timeout.

## P2 annotations

Plan: `docs/superpowers/plans/2026-12-10-p2-annotations.md`


### Rulings (25)

- - Task 1: Ruling: device.ts stays free of runtime obsidian imports — platformLabel(Platform) is passed in by the caller — so it is unit-testable without mocks — cost if wrong: none.
- - Task 1: Ruling: a non-Latin file name slugs to "paper" (collisions between such files share a data folder until P4 gives them an arXiv/DOI key) — cost if wrong: two non-Latin-named, unidentifiable PDFs share annotations; mitigated in Task 5 by preferring the note's pp-key.
- - Task 2: Ruling: `pp-key` is written JSON-quoted in YAML (`pp-key: "1706.03762"`) — unquoted, YAML reads arXiv ids as numbers; the same rule applies to paper-note frontmatter in Task 7/P4 — cost if wrong: none.
- - Task 2: Ruling: the text anchor `t` (text-layer item/offset range) from spec §5 is not stored; highlights are rendered from PDF-space rects `r`, which survive zoom/rotation, and the quote is stored for search. Re-anchoring after the PDF file itself changes is out of scope for v1 — cost if wrong: highlights drift if a user replaces a PDF with a different version under the same key.
- - Task 2: Ruling: visible quote/comment text has "%%" broken with a zero-width space so it can neither open an Obsidian comment nor fake a `%%pp` record; the JSON (with % escaped as %) is the source of truth — cost if wrong: none.
- - Task 3: Ruling: the store also adopts records from its *own* file when that file changes outside the plugin (Obsidian's link updater after a PDF rename, a restore) — merge-only, never drops — cost if wrong: none.
- - Task 3: Ruling: debounce timers are injected (default window.setTimeout, popout-safe per obsidianmd lint); tests pass a no-op scheduler and drive saves with flush() — cost if wrong: none.
- - Task 3: Ruling: writes are serialized through a promise chain and skipped when the encoded text equals the last write — cost if wrong: none.
- - Task 4: Ruling: viewport math uses viewport.transform directly (no pdf.js import), tested against a literal copy of pdf.js 6.5's PageViewport formula for 0/90/180/270°, two scales and an offset viewBox — cost if wrong: none.
- - Task 5: Ruling: paper identification (arXiv/DOI from file name, page-1 stamp, metadata DOI) is shared in src/reader/identify.ts (cached per document) and now also used by the citation resolver — cost if wrong: none.
- - Task 5: Ruling: a note's pp-key is read with frontmatterKey(), which also accepts numbers (YAML may parse an unquoted arXiv id as a number) — cost if wrong: none.
- - Task 5: Ruling: quote text comes from the cloned selection with pdf.js's <br> line breaks turned into spaces (Range.toString() glued lines together: "orconvolutional"); rect coordinates are rounded to 0.01 pt — cost if wrong: none.
- - Task 5: Ruling: the layer is inserted right after .canvasWrapper (below the z-index:0 text layer) so highlights blend with the page while selection still hits text; highlights use multiply, or screen under .pp-dark — cost if wrong: none.
- - Task 6: Ruling: comment typing saves every 500 ms without undo entries and records ONE undo step (opened → final) when the editor closes; color/kind changes are separate undo steps — cost if wrong: none.
- - Task 6: Ruling: Mod+Z/Mod+Shift+Z live on the PaperView's own Scope and fall through (return true) while an input/textarea is focused, so text undo inside the comment box still works — cost if wrong: none.
- - Task 6: Ruling: "Copy link" uses fileManager.generateMarkdownLink with subpath `#page=P&ann=ID` and alias `p.P`, so it follows the vault's wikilink/markdown-link setting — cost if wrong: none.
- - Task 6: Ruling: sticky notes are a 16 pt box centred on the click; the note tool switches itself off after one placement (Esc also cancels) — cost if wrong: none.
- - Task 7: Ruling: one RecordStore per paper key is shared through plugin.annotationStores (ref-counted) by PDF views and note blocks, so edits show up live in both; vault-event reloads (Task 8) go through the same registry — cost if wrong: none.
- - Task 7: Ruling: the note block renders annotationsToMarkdown via MarkdownRenderer (native internal links, ==highlights==), re-rendering 200 ms after store changes; sanitizeTitle (tested) is introduced here for note names and reused by P4 — cost if wrong: none.
- - Task 7: Ruling: the minimal note's title is the PDF's Info Title when longer than 3 chars, else the file name (arXiv PDFs have no Title, so "1706.03762"); P4 import fills in the real title — cost if wrong: note named after the file until import.
- - Task 8: Ruling: the brief's unit test (deleting a peer file keeps our newer versions) already existed from Task 3; added rename and move-out characterization tests, which pass without new store code — the new code is the vault-event glue (AnnotationStores.watchVault: create/modify/delete/rename under the data folder, registered after layout-ready) — cost if wrong: none.
- - Final: Ruling: the old paperKey assertion `論文.pdf → "paper"` is replaced by `---.pdf → "paper"` — the behaviour it pinned is the bug Important 5 fixes; the empty-slug fallback is still pinned — cost if wrong: none.
- - Final: Ruling: re-graded Minor 3 (stale PDF path after rename) to Important — the Important 2 fix rewrites the own file, so stale paths would be written back over Obsidian's link update — fixed: paperStores "renaming the PDF updates the path written into annotation links" RED→GREEN; CLI: rename there and back (with "Just once" link updates) leaves all 5 links on the current path.
- - Final: Ruling: re-graded Minor 6 (ctx.frontmatter in Live Preview) to Important — CLI confirmed every paper note showed "no pp-key" in Live Preview — fixed: frontmatter "blockKey: …" RED→GREEN; CLI: Live Preview block shows 5 links.
- - Final: Ruling: declined items (iPad behaviour, rotate control, highlight blink on zoom, gap selections, tombstone GC, CSS in color, block key paths, device-id collisions, tie-breaks, P1 heuristics, findPaperNote scans) — stand as the reviewer framed them: deferred by the user (iPad), cosmetic, allowed by the spec, or settled earlier — cost if wrong: small.

### Deferred minors (10)

- - Final: minor (deferred): `%%` or a leading ``` in a comment breaks the note block and pasted markdown (Minor 1).
- - Final: minor (deferred): undo vs an open editor — comment step lost after a colour change in the same session; Mod+Z with the editor open is reverted on close; snapshot undo can revert other devices' later field edits (Minor 2).
- - Final: minor (deferred): paper notes can be created twice within the metadata-cache lag; open-paper-note names by basename (Minor 4) — P4's importer touches this path.
- - Final: minor (deferred): pending debounced saves may be lost on app quit (Minor 5).
- - Final: minor (deferred): parseBlock and code-block empty states lack unit tests (Minor 7).
- - Final: minor (deferred): decode drops unknown fields, so an older plugin version strips newer fields (Minor 8).
- - Final: minor (deferred): an unquoted numeric pp-key loses trailing zeros (Minor 9).
- - Final: minor (deferred): the data-folder setting applies per keystroke and doesn't reopen stores or move data (Minor 10).
- - Final: minor (deferred): the two-column reference-region rule also applies on single-column pages (Minor 11).
- - Final: minor (deferred): palette names aren't passed through the `%%` breaker (Minor 12).

## P3 ink

Plan: `/Users/duoan/Projects/obsidian-paper-plus/docs/superpowers/plans/2026-12-10-p3-ink.md`


### Rulings (11)

- - Task 2: Ruling: simplification is Ramer–Douglas–Peucker with eps 0.15 pt plus a pressure tolerance of 0.1 (not a plain 0.3 pt distance filter as the plan sketched) — a distance filter keeps every point of a long fast stroke; RDP collapses a 2,000-point straight line to 2 points and keeps curves within 0.15 pt — cost if wrong: none visible (0.15 pt is far below a pen width).
- - Task 2: Ruling: mouse strokes (every pressure 0.5) are drawn with thinning 0 (even width) rather than perfect-freehand's simulated pressure, because simulated pressure depends on point spacing, which simplification changes — cost if wrong: mouse ink looks less "calligraphic".
- - Task 3: Ruling: the view's undo history is `view.edits` (EditHistory) — `view.history` already names the back/forward navigation history — and UndoStack became generic over its entries (tests retyped to UndoStack<Change<Item>>) — cost if wrong: none.
- - Task 3: Ruling: the registry moved to src/store/paperStores.ts as PaperStores (acquire/release take the kind); a selection spanning pages is now one undo step instead of one per page — cost if wrong: none.
- - Task 4: Ruling: outline paths are cached per stroke version (id:ts) because they are in PDF units and don't depend on zoom; pdf.js still removes the layer on reset, so it is re-added on pagerendered like the annotation layer — cost if wrong: none.
- - Task 5: Ruling: ink settings are `ink: {pen: {color, width}, highlighter: {color, width}}` (palette index + width-preset index, presets pen [1, 1.5, 2.5] / highlighter [6, 10, 16]; defaults pen blue/1.5, highlighter yellow/10) instead of inkPenWidth/inkHighlighterWidth/inkColorIndex — one shared colour index would make the pen yellow (unreadable on white) or the highlighter blue; the default widths match the plan's 1.5 and 10 — cost if wrong: none (validated by mergeSettings, tests).
- - Task 5: Ruling: no settings-tab entries for ink — the ink bar remembers colour and width per tool, so a second place to set them adds nothing — cost if wrong: a later settings-tab line.
- - Task 5: Ruling: the laser works anywhere over the reader (its own pointer, not tied to a page), not only on pages — cost if wrong: none.
- - Task 5: Ruling: Apple Pencil vs finger arbitration on iPad (touch-action / stylus touchType, Scribble) is left to the iPad adaptation phase per the user's instruction to defer iPad work; on desktop, mouse draws only with a tool and fingers never draw — cost if wrong: iPad drawing needs that phase before it works.
- - Final: Ruling: drawing in an inactive split pane — CLI: the pane under the stroke becomes the active leaf, so Cmd-Z goes to it — stands — cost if wrong: none.
- - Final: Ruling: other declined items (highlighter blend: screenshot-verified; ink doesn't create a paper note — the note lists text annotations and P4 creates notes on import; SVG live layer instead of canvas — measured fast; Esc drops tools in every view like the note tool; eraser limited to its start page — consistent with Focus 5; storage design) stand — cost if wrong: small.

### Deferred minors (9)

- - Final: minor (deferred): ink and highlights blink out during zoom until pagerendered (Minor 3).
- - Final: minor (deferred): a scroll or zoom mid-stroke offsets the rest of the stroke (Minor 4).
- - Final: minor (deferred): a fast eraser swipe can skip thin strokes (samples, not segments) (Minor 5).
- - Final: minor (deferred): strokes drawn before the ink store opens are dropped silently (Minor 6).
- - Final: minor (deferred): a lost pointerup leaves a stuck gesture (Minor 7).
- - Final: minor (deferred): quadratic per-page grouping and one notify per erased stroke (Minor 8).
- - Final: minor (deferred): the module-global path cache can grow and thrash (Minor 9).
- - Final: minor (deferred): decodeInk doesn't validate width/opacity/color/created (Minor 10).
- - Final: minor (deferred): the cross-device erase test doesn't exercise an older copy; svgTransform test compares strings only (Minor 11).

## P4 library

Plan: `/Users/duoan/Projects/obsidian-paper-plus/docs/superpowers/plans/2026-12-10-p4-library.md`


### Rulings (26)

- Task 1: Ruling: Semantic Scholar answered 429 to every unauthenticated fixture request (8 tries over 4 min) — committed the arXiv/OpenAlex/input part as 5221084 and keep fetchS2Paper/matchS2Title (coded, 2/3 tests green) uncommitted until the live fixture is captured; Task 2 starts meanwhile (no shared files) — cost if wrong: none. Fixture trimmed to the fields read (OpenAlex 33 KB → 5 KB).
- Task 2: Ruling: frontmatter values are written as JSON (flow arrays for authors/tags/aliases) — valid YAML that Obsidian reads, and lets the test parse every line strictly without a YAML dependency; status/added/tags stay out of paperFrontmatter so filling an existing note never resets them — cost if wrong: Obsidian rewrites flow arrays as block lists on the first property edit (cosmetic).
- Task 1: Ruling: S2 stayed rate-limited (429) for every unauthenticated capture, curl and Obsidian alike — the S2 tests use an inline response in the Graph API's documented shape (fields as captured earlier in s2-references.json) instead of a live fixture; a live-fixture test is added if a capture succeeds later — cost if wrong: a field-shape drift in S2's paper endpoint would only show in the CLI import check (where S2 answered once: LSTM authors).
- Task 3: Ruling: the pure parts (isPdf, pdfDownloadUrl, lookupPaper, upgradeNoteBody, fillFrontmatter) live in lookup.ts/noteTemplate.ts and importer.ts only orchestrates — modules that import obsidian can't load under vitest — cost if wrong: none.
- Task 3: Ruling: PaperImporter.import(ref, label) takes the user's input as a label for messages (brief: import(ref)); upgradePaperNote moved here from Task 5 as already ruled; references come from plugin.referencesFor(meta), a stub returning undefined (block left alone / empty in new notes) until Task 4 — cost if wrong: none.
- Task 3: Ruling: S2's title wins over arXiv's (reference lists — and so unresolved [[Title]] links — use S2 titles); url is the arXiv abs page, else doi.org, else S2; OpenAlex only when abstract or venue is still missing — cost if wrong: odd S2 capitalisation in a few titles.
- Task 3: Ruling: a made-up title (note basename, pp-key, or linked PDF basename — what minimal notes get) is replaced on import; any other title is the user's and kept — cost if wrong: a user who titled a note exactly like its PDF file name gets the real title.
- Task 4: Ruling: references come from Semantic Scholar only — OpenAlex's referenced_works for 1706.03762 lists 94 works including unrelated ones (microfluidics, tumour NMR), which would put false edges in the graph; S2 failures are retried twice (2 s, 5 s, retryWhileNull) and otherwise reported ("add a key or try later"), leaving the block as it was — cost if wrong: users without an S2 key sometimes have to re-run Refresh references.
- Task 4: Ruling: the index also finds minimal notes (no arxiv/doi fields) through the pp-key their ids produce, and paperIds falls back to an arXiv-shaped pp-key; DOIs in links have ( ) < > space percent-encoded so the markdown link stays intact — cost if wrong: none.
- Task 5: Ruling: autoNamed lives in sanitize.ts (pure; tests can't load obsidian) and also accepts a " 2"-style clash suffix; the import keeps the PDF's existing key (its note's, else the view's) so annotations stay attached even when the metadata would give another key — cost if wrong: none.
- Task 6: Ruling: client.beta.messages.create + SummarySchema.safeParse instead of messages.parse — the SDK's parse throws "Failed to parse structured output" on a truncated answer before stop_reason can be read, which would hide the max_tokens case; the beta namespace's helper is betaZodOutputFormat (helpers/beta/zod), not zodOutputFormat — cost if wrong: none (same request body).
- Task 6: Ruling: SDK 1.19 sends the key as "Authorization: Bearer <key>" (no x-api-key); a key passed in code makes the client skip ANTHROPIC_* env and profile lookup — the test asserts the bearer header and that the key is in neither URL nor body — cost if wrong: none.
- Task 6: Ruling: keywords are added to the note's existing keyword links (case-insensitive), never replacing ones the user set; the 600-page check runs only when the PDF is open in a view (else the API's own error is shown) — cost if wrong: re-generating can accumulate near-synonym keywords.
- Task 7: Ruling: conceptNote() takes no name (brief: conceptNote(name)) — the body doesn't use it; concept names that aren't safe file names as written are skipped rather than created under a different name their links wouldn't reach — cost if wrong: a keyword typed with "/" or "#" gets no concept note.
- Final: Ruling: Minor 12 (case-insensitive file names) verified, not a bug — Obsidian refuses vault.create ("File already exists.") and vault.rename ("Destination file already exists!") onto a case variant; original text intact — cost: such an import fails with that message instead of adding " 2" (deferred minor below).
- Final: Ruling: declined "iOS runtime / base64 memory for a 30 MB PDF" — belongs to the iPad adaptation phase the user scheduled last — cost if wrong: summaries of large PDFs may fail on iPad until then.
- Final: Ruling: declined "live Claude call not made" — waits for the user's OK (it costs money) — cost if wrong: an API shape error shows only on the first real use.
- Final: Ruling: declined "bundle +89 KB, lint warning" — accepted earlier — cost: none.
- Final: Ruling: declined "clicking an unresolved [[Title]] creates a stub outside Papers/ that can shadow a later import" — Obsidian's own behavior; the later import still creates its note in Papers/ and relinks by id — cost if wrong: two notes with one title until the user deletes the stub.
- Final: Ruling: declined "file-name byte limits and Windows reserved names" — Mac and iPad only — cost if wrong: very long CJK titles may fail on other platforms later.
- Final: Ruling: declined "two concurrent imports of one paper" — one user, one command at a time — cost: a " 2" note in a race.
- Final: Ruling: declined "iCloud conflict copy of a paper note shares its pp-key" — the copy is the user's to resolve; findPaperNote may pick either — cost: an import may update the copy.
- Final: Ruling: declined "old-style arXiv id with uppercase subject class via a lower-cased arXiv DOI" — rare input — cost: a lower-cased key for that paper.
- Final: Ruling: declined "DOIs with # or ? in S2/OpenAlex URLs" — rare; lookup fails cleanly — cost: such DOIs import with less metadata.
- Final: Ruling: declined "custom model ids that reject effort/fallbacks show a 400" — advanced setting; the API message names the problem — cost: none.
- Final: Ruling: declined "effort / max_tokens tuning for very long papers" — needs real calls to tune — cost: a very long paper may hit max_tokens and show that reason.

### Deferred minors (9)

- Final: minor (deferred): in-vault reference lines drop the arXiv/DOI link, so a declined link update after a rename leaves them stale (references.ts:65).
- Final: minor (deferred): autoNamed misses P2 minimal notes named from the PDF's metadata title; a user title equal to the note name counts as made-up.
- Final: minor (deferred): the 32 MB check uses raw PDF bytes, not the base64 request size (24–32 MB PDFs fail with the API's 413).
- Final: minor (deferred): Generate summary / Refresh references from an open PDF create the minimal note before checking the key or S2.
- Final: minor (deferred): reference dedup by title drops a different paper with the same title.
- Final: minor (deferred): conceptNames makes concept notes for plain-text keywords nothing links to.
- Final: minor (deferred): S2 paper lookups aren't retried on 429 and the message blames the id.
- Final: minor (deferred): title-based keys can collide for two papers with the same title and no ids.
- Final: minor (deferred): a case-variant note name makes import fail with "File already exists." instead of adding " 2".

## P5 export and polish

Plan: `docs/superpowers/plans/2026-12-10-p5-export.md`


### Rulings (17)

- Task 1: Ruling: brief's test expected a single-point stroke to use the 8-point octagon — perfect-freehand already returns a round outline for one point (radius ≈ 0.7 × width), so the test checks the outline stays within one width of the point; the octagon fallback stays for degenerate outlines — cost if wrong: none (strokeOutlinePath output pinned unchanged).
- Task 2: Ruling: highlight opacity is the annotation's /CA 0.45 and the appearance's GS0 carries only the blend mode (plan put /CA /ca in GS0 too) — a reader that honors both would apply 0.45 twice (≈0.2); /CA alone is honored by readers that draw the AP and by those that regenerate it — cost if wrong: none seen (pdf.js and PDFKit both draw it).
- Task 2: Ruling: an owner-password-only source exports to a decrypted copy — that is what @cantoo/pdf-lib does after a password load (it deletes /Encrypt); the copy opens everywhere without a prompt but loses the publisher's advisory permission flags — cost if wrong: a shared copy no longer asks readers to respect "no copying" flags.
- Task 2: Ruling: cantoo keeps the source's cross-reference streams as ordinary objects (as raw PDFInvalidObject after a decrypting load); they still named /Encrypt (cantoo's own reopen then demanded a password) and, for xref-stream sources, held the only /Info (the title was lost). exportAnnotatedPdf recovers /Info and /ID from them and deletes them plus the orphaned encryption dict before saving — test "a PDF encrypted with only an owner password…" RED (NEEDS PASSWORD / encrypted) → GREEN for AES-256 and RC4-128; PDFKit opens AES-256/AES-128/RC4-128/RC4-40 copies unencrypted with title and highlight — cost if wrong: an unusual xref layout keeps the stale object (same as before the fix).
- Task 2: Ruling: brief's test reloaded the encrypted export with pdf-lib to prove "opens without a password"; the proof is now pdf.js reading it plus pdf-lib loading it with no password option; RC4 fixtures pass allowWeakCryptography (cantoo refuses RC4 otherwise); pdf.js 6 has no isEvalSupported option — cost if wrong: none.
- Task 3: Ruling: the Notice counts annotations and ink together ("Exported N annotations") — ink strokes are Ink annotations in the PDF and exportAnnotatedPdf reports one written count — cost if wrong: none.
- Task 3: Ruling: Export is unavailable on an annotated copy itself (command hidden, no menu item) — exporting a copy would write its built-in annotations a second time; the file-menu item appears only when the paper key is known (open Paper Plus view or a paper note linking the PDF) — cost if wrong: a PDF with annotations but no note and no open view needs opening first.
- Task 4: Ruling: the first settings group (open PDFs in Paper Plus, dark pages) has no heading, then Citations, Library, AI summary and the existing "Highlight colors" heading (plan said five headings starting with Reader) — Obsidian's settings guidelines say the top group goes without a heading — cost if wrong: none.
- Task 4: Ruling: scripts/notices.ts is TypeScript run directly by Node 24 (type stripping) so the test can import it; the production build writes build/meta.json (git-ignored) for it. Two bundled packages ship no license file (monkey-around ISC, standardwebhooks MIT): their notice links the SPDX text — test "renderNotices: a package without a license file…" RED → GREEN. The Anthropic SDK is Apache-2.0, not MIT; README says so — cost if wrong: none.
- Final: Ruling: declined "iPad Scribble guidance" — done in P6 Task 5 (README) — cost: none.
- Final: Ruling: declined "stores acquired without pdfPath can rewrite data-file links with an empty PDF name after adopting a conflict copy" — predates P5 (code block, copy annotations); positions are in the JSON so nothing is lost, only the callout's link back to the PDF until the reader rewrites the file — cost if wrong: data-file links show no PDF name for a while.
- Final: Ruling: declined "publisher permission flags dropped in decrypted copies" — Task 2 ruling stands — cost: the copy can be printed/copied freely where the original asked readers not to.
- Final: Ruling: declined "digital signatures invalidated by the rewrite" — the original stays signed and untouched — cost: the copy shows an invalid signature.
- Final: Ruling: declined "a user's own file named x.annotated.pdf is replaced" — the plan's re-export rule; the name is specific to Paper Plus — cost: such a file is replaced (it stays in Obsidian's file recovery / iCloud versions).
- Final: Ruling: declined "~126 KB of unused cantoo dependencies" — spec names @cantoo/pdf-lib — cost: slower first load by a few ms.
- Final: Ruling: declined "Acrobat/Chrome rendering and iPad timing unverified" — the iPad checklist has an export item; README claim deferred above — cost: an export may look different in PDFium until checked.
- Final: Ruling: declined "/EncryptMetadata false sources" — no fixture without qpdf; cantoo reads the flag — cost: such a copy might keep metadata unreadable.

### Deferred minors (9)

- Final: minor (deferred): annotations with no rects are dropped silently and counted in neither number (pdf.ts).
- Final: minor (deferred): highlighter ink pre-tinted at full opacity becomes an opaque band if another app regenerates its appearance after the user edits the stroke there (refines the Task 3 tint ruling: Ink is worse than Highlight).
- Final: minor (deferred): orphan object streams from the source are carried into the copy (a few percent larger; dropStaleXrefs could drop /Type /ObjStm).
- Final: minor (deferred): large PDFs export on the main thread with no guard (514 pages 3.3 s, 0.6 s longest stall; a 132k-object file 39 s); one extra full copy of the bytes in main.ts.
- Final: minor (deferred): the file menu still offers "Open in Paper Plus" on an .annotated.pdf copy, which draws every annotation twice.
- Final: minor (deferred): S.exportNoPdf is unused.
- Final: minor (deferred): scripts/version-bump.ts uses the same file:// main-guard as the old notices script (silently does nothing from a path with spaces; the release workflow's tag check would catch the mismatch). notices.ts no longer has one.
- Final: minor (deferred): README says "Colors" where the app says "Highlight colors", and names Acrobat and Chrome as showing exports, which only pdf.js and PDFKit verified.
- Final: minor (deferred): certificate-encrypted (Adobe.PubSec) PDFs are reported as needing a password; the reason comes from a regex on the error text.

## P6 iPad

Plan: `docs/superpowers/plans/2026-12-10-p6-ipad.md`


### Rulings (13)

- Task 2: Ruling: no two-finger pan during a pinch (pdf.js updateScale's pan option) — zoom centers on the fingers' midpoint and the page scrolls normally after — cost if wrong: a pinch can't also drag the page sideways in one motion.
- Task 4: Ruling: the CSS build's .pp-view prefixing made any body-class rule unmatchable (built '.pp-view .is-phone .pp-toolbar'); my first GREEN check put is-phone inside the view and was false. Fixed in the build (scripts/scope.ts: Obsidian body classes stay in front of the scope) — tests 'scopeSelector…' RED (module missing) → GREEN; rebuilt styles.css differs from the old build only in the three phone selectors — cost if wrong: none; plan said CSS only.
- Task 5: Ruling: the checklist is in Chinese (the user runs it), the README stays English; the Scribble note is in the README only, not the settings page (spec §6 says settings page and README) — a settings-page note would show on Mac too where it means nothing — cost if wrong: an iPad user who never reads the README doesn't learn about Scribble.
- Final: Ruling: the P1 ctrl/⌘-wheel zoom had the same anchor bug (wheel 1→1.25 drifted 70 px) and is fixed in the same commit, although P6's constraint says desktop behavior must not change — its own comment promised "around the pointer"; the constraint guards against regressions, not against fixing this — cost if wrong: none expected; desktop zoom now keeps the point under the pointer (drift 0).
- Final: Ruling: declined "iOS event details (palm as touches, pointer/touch order, pointercancel on long-press)" — need a device; the checklist covers each — cost if wrong: a gesture misbehaves on iPad until the checklist reports it.
- Final: Ruling: declined "no two-finger pan during a pinch" — Task 2 ruling stands — cost: as recorded there.
- Final: Ruling: declined "scroll cost of non-passive touch listeners" — the plan's architecture needs them; checklist line on smooth scrolling — cost if wrong: scrolling feels heavier on iPad.
- Final: Ruling: declined "pdf.js clears the text selection on zoom" — pdf.js behavior, same as wheel zoom — cost: a pinch drops a selection.
- Final: Ruling: declined "tapping the bar on iOS may clear the selection before click" — device-dependent; checklist line covers it; fix path noted (act on pointerup with a cached Range) — cost if wrong: highlighting from the bar fails on iPad until fixed.
- Final: Ruling: declined "phone layout beyond the toolbar (ink bar, search bar, popovers)" — the plan covers the toolbar; the user's devices are Mac and iPad — cost: cramped secondary bars on phones.
- Final: Ruling: declined "Windows touchscreens and pens" — outside the user's platforms — cost: untested there.
- Final: Ruling: declined "Obsidian's submission rules not re-fetched by the reviewer" — I read them from obsidian-developer-docs on 2026-12-10 — cost: none.
- Final: Ruling: declined "local paths in docs/superpowers" — publishing.md raises it for the user before going public — cost: none while private.

### Deferred minors (6)

- Final: minor (deferred): the selection settle timer isn't cleared on view unload, and Shift+arrow selections rebuild the bar twice (a swatch click in that 250 ms window can be lost).
- Final: minor (deferred): a slow pinch with one finger resting on a citation can open the citation card (long-press timer isn't cancelled by a second pointer).
- Final: minor (deferred): scripts/version-bump.ts does nothing (exit 0) from a path with spaces or non-ASCII characters; the release workflow's tag check catches it after the tag is pushed.
- Final: minor (deferred): scope.ts mis-scopes compound body-class selectors (.theme-dark.is-mobile .x, body.is-phone .x); none are used.
- Final: minor (deferred): the Scribble note is in the README only, not the settings page (Task 5 ruling; Platform.isIosApp would answer the Mac concern).
- Final: minor (deferred): scripts/ isn't linted, and nothing declares Node ≥ 22.18 for node scripts/*.ts (engines or .nvmrc).


## After P6

- 2026-12-10: Decision (owner): Paper Plus is desktop only; iPad is dropped. The manifest says isDesktopOnly, as Obsidian requires of a plugin that uses Node APIs (the local-agent summary route). Removed: the summary route's iPad branch, iPad text in settings and README, iOS-only CSS, the mobile canvas limit, and docs/ipad-checklist.md (never run on a device). Kept: pen, touch and pinch handling, which also serve desktop touchscreens and drawing tablets, and the P6 plan as a record.
