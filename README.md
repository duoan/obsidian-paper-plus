# Paper+

An Obsidian plugin for reading academic papers. It has its own PDF reader built on [pdf.js](https://mozilla.github.io/pdf.js/), and targets Obsidian on macOS and iPadOS, where it's developed and tested. Windows and Linux should work but haven't been tested.

![Paper+ demo: hovering a citation and a figure link, highlighting, the pen, the laser pointer, and original page colors](docs/demo.gif)

*Resting on a citation and on a figure link, highlighting a sentence, circling a phrase with the pen, the laser pointer, and showing the page in its original colors and back.*

<p>
<img src="docs/screenshots/01-dark-citation-preview.png" width="49%" alt="A paper in dark mode, with the preview of a cited paper">
<img src="docs/screenshots/02-import-from-link.png" width="49%" alt="Importing a paper from a link to its page">
<img src="docs/screenshots/03-highlights-and-ink.png" width="49%" alt="Highlights, an underline, highlighter and pen strokes on a page">
<img src="docs/screenshots/04-paper-note-and-graph.png" width="49%" alt="A paper note with its AI summary, beside the graph of papers and concepts">
</p>

**Install it from Obsidian:** Settings → Community plugins → Browse, search for **Paper+**. It's also on its [page in the community directory](https://community.obsidian.md/plugins/paper-plus).

## Features

### Reader
- Paper+ opens PDFs in place of Obsidian's built-in viewer. You can turn this off in settings. The file menu has **Open in Paper+** and **Open in default PDF viewer**.
- Scrolling, zoom (trackpad pinch or Cmd/Ctrl-scroll), fit width, page numbers, search (Cmd/Ctrl-F), outline, and text selection.
- Each tab reopens on the page you were reading.
- Back and forward buttons move between places you jumped to with links or the outline.
- Links look plain, as in a browser's PDF viewer: no box over a hovered link, and no coloured boxes around links, which some LaTeX papers add (red for sections and figures, green for citations).
- Deep links like `[[paper.pdf#page=5]]` open on that page; `[[paper.pdf#page=5&ann=<id>]]` scrolls to an annotation and flashes it.

### Dark pages
- Pages follow your Obsidian theme: the background takes the theme color and text takes the theme text color.
- Raster images (photos, plots saved as images) keep their original colors.
- A toolbar button shows one paper in its original colors. That choice is remembered per file.

### Citations
- Clicking a citation like `[12]` opens the cited paper in your browser. The link is chosen in this order:
  1. An arXiv id, DOI or URL in the reference entry itself.
  2. A match in this paper's Semantic Scholar reference list.
  3. Crossref.
  4. A Google Scholar search, if nothing else matches.
- To jump to the reference list instead, choose that under **Clicking a citation** in settings. Cmd/Ctrl-click always does the other one; after a jump, the toolbar's Back button returns you to where you were reading.
- Figure, section, equation and appendix links jump as usual, including ones that come after the reference list.
- In a PDF without links (some publishers' and printed PDFs), Paper+ reads the reference list from the page text and turns the citations it finds into links: numbered ones like `[12]` or `[3, 7–9]`, and author-year ones like `(Gehring et al., 2016)`, `Wu et al. (2016a, 2016b)` or `(Hochreiter & Schmidhuber, 1997)`. They work like any other citation link. A citation becomes a link only when it matches an entry of the list.
- Resting the mouse on a link inside the paper (a citation, or a link to a table, figure, equation or section) shows the page where it goes, at the reader's zoom and colors, in a small window you can scroll, much like Zotero. While it's open the link is shaded and the window points at it. Moving onto the window keeps it open; moving away, clicking anywhere or scrolling the paper closes it. Your own highlights and ink aren't drawn in it. Turn it off under **Preview links on hover**.
- On a touchscreen, rest a finger on the link for half a second to see the same preview. It stays when you lift your finger, so you can scroll it; tap anywhere else to close it. A quick tap follows the link as usual.

### Annotations
- Select text and pick a color to highlight it, or use the underline and comment buttons in the bar that appears. The **Highlight selection** and **Underline selection** commands use the first palette color.
- Click an annotation to change its color or kind, write a comment, copy a link to it, or delete it.
- The sticky-note button in the toolbar places a note anywhere on a page.
- Cmd/Ctrl-Z and Cmd/Ctrl-Shift-Z undo and redo annotation and ink changes (one history per open PDF, for the current session).
- The first annotation on a paper creates a short paper note in your notes folder (`Papers/` by default). Its `paper-plus` code block lists every annotation by page, each linking back to its place in the PDF, and updates as you annotate.
- **Copy annotations as markdown** puts the same list on the clipboard, to paste into any note. **Open paper note** opens (or creates) the note for the current PDF.
- The palette has five colors. You can give each a name (say, yellow = key point, red = question) in settings.

### Ink
The toolbar's second group holds four tools. Click one to pick it; click it again, or press Esc, to put it down.

- **Pen** draws with your pen's pressure (a mouse draws an even line). **Highlighter** draws a wide, see-through stroke that doesn't hide the text. Both remember their own color (from the palette) and one of three widths, chosen in the bar under the toolbar.
- **Eraser** removes every stroke it touches. One drag is one undo step.
- **Laser pointer** leaves a red trail that fades after a moment. Nothing is saved, so it's handy when presenting a paper.
- While a tool is on, the mouse belongs to it: text selection, links and annotation clicks come back when you put the tool down. A tap draws a dot.
- Strokes are stored in PDF coordinates, so they stay sharp and in place at any zoom. In dark pages the highlighter blends so the text stays readable.
- On iPad, Apple Pencil draws and fingers keep scrolling, even with a tool on. While a stroke is in progress, a palm resting on the screen doesn't move the page. If the Pencil writes text instead of drawing, turn off Scribble in the iPad's Settings → Apple Pencil.

### Touch
- Pinch with two fingers to zoom; it centers on your fingers.
- Select text with the iOS selection handles: the highlight bar appears under the selection and follows it as you drag the handles.
- Rest a finger on a link to preview where it goes (see Citations).
- On a phone the toolbar is a single row that scrolls sideways.

### Library
Paper+ keeps one note per paper, linked to its PDF, its references and its concepts, so the graph view shows how your papers connect.

- **Import paper** takes an arXiv id or link, a DOI, or a Semantic Scholar paper link. It looks the paper up on Semantic Scholar, arXiv and OpenAlex, saves the PDF to `Papers/pdf/` under the paper's title when a free copy exists (arXiv, or an open-access link), and writes the paper note. If the paper already has a note, the note is filled in instead: only missing fields and sections are added, and your text stays as it is.
  - It also takes any other link to a paper: its PDF, or its page at ACL Anthology, NeurIPS, PMLR, CVF, a journal or a publisher. The paper is found from the page's citation tags, or from the arXiv id, DOI or title in the PDF, and the PDF the link leads to is the one saved. A PDF that can't be matched to a paper is saved and opened without a paper note.
  - OpenReview only lets web browsers in, so its links don't work. Download the PDF in your browser, put it in your vault and run Create note for this PDF, or import the paper by its arXiv id. Pages behind a sign-in or paywall work the same way.
- **Create note for this PDF** does the same for the PDF you have open. It finds the paper from the arXiv id or DOI printed in the PDF, or else by the PDF's title on Semantic Scholar (from its metadata, or the largest text on page 1). A note still named after the PDF file is renamed to the paper's title, and so is a PDF named only by its arXiv id (as arXiv names downloads, and as older versions of Paper+ saved them). Annotations stay with the paper when its PDF is renamed.
- **Refresh references** fills the note's References section from Semantic Scholar. Papers you already have link to their notes. Others get a link to the note they would have (`[[Paper Title]]`, shown as an unresolved link) plus their arXiv or DOI link. When you import one of them later, the links in other notes start working; where the names differ, Paper+ updates the matching lines.
- **Generate summary** asks Claude for an English summary (one line, summary, problem, method, results, limitations) and 3–8 keywords. The summary goes in the AI Summary section and the keywords become links in the note's `keywords` property, like `[[Mixture of Experts]]`. Claude is shown the concept names you already have so it reuses them. You can turn on **Summarize on import** in settings.
  - On a computer with the [Paper+ Agents](https://github.com/duoan/obsidian-paper-plus-agents) add-on, Paper+ can do this with a coding agent you already have and are signed in to: [Claude Code](https://claude.com/claude-code), Codex (also the copy inside the ChatGPT app) or Antigravity's `agy`. Then you don't need an API key in Obsidian. By default it uses the first of these it finds; you can pick one in settings. Paper+ Agents is a separate plugin because a plugin that runs programs can only be offered for desktop, and Paper+ also runs on iPad.
  - Claude Code reads the PDF itself. Codex and Antigravity can't take PDFs, so they get the text Paper+ extracts from it: figures are left out, and a scanned PDF without a text layer can't be summarized that way.
  - On iPad, without Paper+ Agents, when none of the agents is installed, or if you choose it in settings, Paper+ uses your Claude API key. On iPad, a summary set to an agent uses the key and says so; on a computer it tells you what's missing instead.
  - Claude Code bills whatever it is signed in to. If you have a Claude subscription but `claude auth status` shows `"authMethod": "api_key"`, Claude Code is using an API key from an earlier Console sign-in, and summaries are charged to that Console account. `claude auth login --claudeai` switches it to your subscription.
  - The brain button at the end of the reader's toolbar runs Generate summary for that PDF in one click. It pulses while the summary is being written.
- **Create concept notes** creates a note in `Concepts/` for each keyword that doesn't have one yet. It never overwrites a note.

A paper note looks like this:

```markdown
---
pp-key: "1706.03762"
title: "Attention is All you Need"
authors: ["Ashish Vaswani", "Noam Shazeer", …]
year: 2017
venue: "Neural Information Processing Systems"
arxiv: "1706.03762"
url: "https://arxiv.org/abs/1706.03762"
pdf: "[[Papers/pdf/1706.03762.pdf]]"
keywords: ["[[Transformer]]", "[[Self-Attention]]"]
status: to-read
tags: ["paper"]
---
## Abstract
## AI Summary
%% pp:begin summary %% … %% pp:end %%
## Annotations
(the live annotations block)
## References
%% pp:begin references %% … %% pp:end %%
```

The parts between `%% pp:begin … %%` and `%% pp:end %%` belong to Paper+ and are rewritten only when you run Import, Create note for this PDF, Refresh references or Generate summary. Everything else is yours: write anywhere outside those markers and it is never touched. Paper+ only ever changes notes that have a `pp-key`, and never replaces an existing file.

Graph tips: filter with `tag:#paper OR tag:#concept` to see papers and concepts only. Unresolved reference links show papers you cite but haven't imported; turn on **Existing files only** to hide them.

### Export
**Export annotated PDF** (in the command palette, and in a PDF's file menu) writes a copy next to the PDF, `paper.annotated.pdf`, with your highlights, underlines, notes and ink saved as standard PDF annotations. Preview, Acrobat, Chrome, Firefox and Obsidian's own viewer show them, and comments appear as the annotations' notes. The original PDF is never changed; exporting again replaces the copy.

- The copy opens in Obsidian's built-in viewer, since its annotations are part of the file. Opened in a Paper+ tab, it shows as a plain PDF: your live annotations and ink stay with the original, so they aren't drawn twice and keep linking to the original.
- PDFs that are encrypted only against editing (common for publisher PDFs) export to an unencrypted copy. PDFs that need a password to open can't be exported.
- Ink keeps its exact shape and width in other readers.

### Sync across devices
Annotations and ink are stored so that iCloud (or any sync that copies whole files) can't lose them:

- Each device writes only its own files, `Papers/_data/<paper>/annotations.<device>.md` and `ink.<device>.md`, so two devices never write the same file.
- Every annotation and stroke carries a timestamp. Paper+ reads all the devices' files for a paper, plus any conflict copies such as `annotations.ipad-7c21 2.md`, and keeps the newest version of each annotation. Deleting an annotation or erasing a stroke writes a deletion marker, so a deletion on one device wins over an older copy on another, including erasing a stroke drawn on the other device.
- When sync brings in another device's file, the open PDF and the paper note update on their own.

The data files are ordinary markdown. Each annotation is a callout with the quoted text, your comment and a link back to the PDF, so they stay readable and searchable without the plugin. Ink files hold one line of JSON per stroke in a `pp-ink` code block; the strokes themselves need Paper+ to be seen.

The data folder is hidden in Obsidian's file list; turn on **Show annotation data in the file list** to see it. It's still in the vault (Finder and the Files app show it), it syncs like any note, and it shows again if Paper+ is turned off. To keep it out of search and the graph as well, add it under **Settings → Files and links → Excluded files**; your comments then stop showing up in search.

`<paper>` is the arXiv id when the PDF has one, else a DOI-based name, else the file name.

## Privacy

Paper+ works offline for reading, annotating, ink and export. It goes online only for the features below, only when you use them, and has no telemetry or background requests. It doesn't read or write files outside your vault, and runs no programs. Summaries with a coding agent are made by the separate Paper+ Agents add-on (below), which looks for the agent's program in its usual install folders and puts a copy of the paper in a temporary folder that it deletes afterwards.

Everything except AI summaries works without an account or payment. Generate summary needs an account with the company whose model writes it (Anthropic, OpenAI or Google), either pay-as-you-go API billing or a subscription that includes its coding agent.

- Citation lookups (clicking a citation) send the reference text, and the open paper's arXiv id or DOI, to Semantic Scholar and Crossref. Clicking a citation opens the cited paper in your browser; when it can't be matched to an arXiv id, DOI or Semantic Scholar paper, that's a Google Scholar search for the reference text.
- Import, Create note for this PDF and Refresh references send arXiv ids, DOIs and paper titles to arXiv, Semantic Scholar and OpenAlex, and download PDFs from arXiv or the open-access link. Importing a link also downloads that link, and the paper's page at the same site when the link is its PDF. No name, email or other personal information is sent.
- **Generate summary sends the paper to the company whose model writes the summary**: the whole PDF to Anthropic (through Claude Code, or to Anthropic's API with your own Claude API key), or its text to OpenAI (Codex) or Google (Antigravity). Only run it on papers you are allowed to share with them.
- **With Paper+ Agents, Generate summary runs a coding agent's program** (`claude`, `codex` or `agy`), and only then. Each run starts in a new empty folder under the system's temp folder, which holds a copy of the paper and is deleted afterwards, and the paper is marked as data, not instructions:
  - Claude Code gets no tools, MCP servers, settings files or hooks, and doesn't save the session.
  - Codex runs read-only, with its shell, browser, computer-use, apps and plugin tools and web search switched off, without your `config.toml` (so without its MCP servers), and doesn't save the session.
  - Antigravity runs with its terminal sandboxed and slash commands off. `agy` always saves the conversation, so Paper+ deletes it afterwards.
- Each agent uses the account it is signed in to: pay-as-you-go API billing is charged per summary, and a subscription (Claude, ChatGPT, Google) counts it against that plan's usage. With the default model (Claude Opus 5.5, $4 / $20 per million input / output tokens) a typical 15–30 page paper costs roughly $0.20–0.40 on API billing. Summarize on import is off by default.
- API keys (Semantic Scholar, optional; Claude, for summaries) live in Obsidian's secret storage on each device and never in the plugin's `data.json`, which syncs with your vault. Each device needs the key once.

## Installing

Paper+ needs Obsidian 1.15.1 or later, on a computer or an iPad. To summarize with a coding agent on a computer, also install **Paper+ Agents** the same way.

- **From Obsidian:** open Settings → Community plugins, turn off Restricted mode if it's on, choose Browse, and search for **Paper+**. Install it, then enable it. The Install button on its [page in the community directory](https://community.obsidian.md/plugins/paper-plus) does the same.
- **By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/duoan/obsidian-paper-plus/releases/latest) and put them in `<vault>/.obsidian/plugins/paper-plus/`, then turn on Paper+ under Settings → Community plugins.

Each release's files carry signed build provenance: `gh attestation verify main.js --repo duoan/obsidian-paper-plus` checks that a downloaded `main.js` was built by this repository's release workflow.

## Settings

All of these show up in Obsidian's settings search.

- **Open PDFs in Paper+** and **Dark pages** (follow the theme, always light, always dark).
- **Citations**: what clicking a citation does (open the cited paper in the browser, or jump to the reference list), whether hovering a link (or resting a finger on it) previews where it goes, and an optional Semantic Scholar API key, which makes lookups faster and more reliable.
- **Library**: the folders for paper notes, PDFs, concept notes and annotation data.
- **AI summary**: what to summarize with (the first agent found, Claude Code, Codex, Antigravity, or the Claude API key; the agents need Paper+ Agents), where each agent is if it isn't found on its own, the model for Codex and Antigravity, the Claude API key and model, and whether to summarize on import.
- **Colors**: the five-color palette and a name for each color.

## Known limitations

- Citations work best with the PDF's internal links, which LaTeX papers built with `hyperref` and most arXiv PDFs have. Without them, Paper+ finds numbered and author-year citations in the text; other styles (`[BMR+20]`, superscript numbers) stay plain text. Scanned PDFs behave like a plain reader.
- No OCR for scanned PDFs.
- Apple Pencil's double-tap and squeeze aren't available to plugins, so switching to the eraser is done on the toolbar.
- Summaries with a coding agent need a computer with Paper+ Agents; on iPad, summaries use your Claude API key.

## Development

```bash
npm install
npm test          # unit tests (vitest)
npm run lint      # eslint with eslint-plugin-obsidianmd
npm run build     # typecheck + production bundle + scoped CSS
npm run deploy    # build and copy main.js, manifest.json and styles.css into the test vault
npm run deploy:mobile  # the same, with the deployed manifest marked not desktop-only, for the iPad
```

`npm run deploy` copies into `$PP_VAULT/.obsidian/plugins/paper-plus/`. `PP_VAULT` defaults to `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/PaperPlusTest`, an iCloud vault that also opens on iPad. Files are copied rather than symlinked because iCloud doesn't sync symlinks.

`npm run deploy:dev` deploys a development build. That build also exposes `app.plugins.plugins["paper-plus"].debugGetPdfjs()`.

The Obsidian CLI is useful while developing:

```bash
obsidian vault=PaperPlusTest plugin:reload id=paper-plus
obsidian vault=PaperPlusTest dev:errors
obsidian vault=PaperPlusTest open path=Papers/pdf/1706.03762.pdf
```

`node scripts/make-sample-pdf.mjs <out.pdf>` writes a small synthetic paper for tests. It has citation links, an outline, a raster image and a References page.

`swift scripts/pdfkit-check.swift <file.pdf> [page out.png]` lists a PDF's annotations as macOS Preview (PDFKit) sees them and can render a page with them, which is how exported copies are checked.

### Layout

| Path | What |
|---|---|
| `src/reader/` | `PaperView` (a `FileView` around pdf.js's `PDFViewer`), toolbar, history, opening redirect |
| `src/theme/` | Dark pages: pixel recoloring that skips image regions |
| `src/citations/` | Citation detection, reference-entry extraction, resolving to URLs, click handling, links for citations in PDFs without them |
| `src/net/` | HTTP over Obsidian's `requestUrl` |
| `src/store/` | Per-device record logs: merge (newest wins, deletion markers), vault I/O, shared per-kind stores, device id, paper keys |
| `src/annotations/` | Annotation model, markdown codec, page layer, selection bar, editor, undo history, note block |
| `src/ink/` | Stroke model and codec, outline geometry (perfect-freehand), page layer, tools and pointer input, laser |
| `src/library/` | Paper notes and the knowledge base: import (arXiv, Semantic Scholar, OpenAlex), note template and managed blocks, references and relinking, concept notes |
| `src/export/` | Annotated PDF export: annotation dictionaries and appearance streams (`@cantoo/pdf-lib`), copy naming |
| `src/ai/` | Summaries: the Claude API request, answer checks, keywords; the route (API key or a local agent) and the bridge to Paper+ Agents, which runs the agents; the PDF's text for agents that read text; a `fetch` over `requestUrl` |
| `tests/` | Unit tests for the logic modules, with fixtures |

## License

MIT, see [LICENSE](LICENSE). `main.js` bundles third-party packages, including [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0) and the Anthropic SDK (Apache-2.0); [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists them with their licenses, which are also appended to `main.js`. The production build (`npm run build`) regenerates both.
