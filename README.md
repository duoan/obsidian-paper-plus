# Paper+

An Obsidian plugin for reading academic papers. It has its own PDF reader built on [pdf.js](https://mozilla.github.io/pdf.js/), and targets Obsidian on macOS and iPadOS, where it's developed and tested. Windows, Linux, iPhone and Android should work but haven't been tested. If a PDF misbehaves on one of them, choose **Open in default PDF viewer** from the file's menu, and please open an issue.

![Paper+ demo: hovering a citation and a figure link, highlighting, the pen, the laser pointer, and original page colors](docs/demo.gif)

*Resting on a citation and on a figure link, highlighting a sentence, circling a phrase with the pen, the laser pointer, and showing the page in its original colors and back.*

<p>
<img src="docs/screenshots/01-dark-citation-preview.png" width="49%" alt="A paper in dark mode, with the preview of a cited paper">
<img src="docs/screenshots/02-import-from-link.png" width="49%" alt="Importing a paper from a link to its page">
<img src="docs/screenshots/03-highlights-and-ink.png" width="49%" alt="Highlights, an underline, highlighter and pen strokes on a page">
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

### Page colors
- Read on white, sepia, green or dark pages, as in reading apps, or let the pages follow your Obsidian theme: white in a light theme, dark in a dark one. Dark pages take the theme's background and text colors.
- The page color button in the toolbar lists the colors, each with a dot of it; the choice applies to every paper. It's also under **Page color** in settings.
- Raster images (photos, plots saved as images) keep their original colors. On sepia and green paper, colored text and figures keep their colors too.
- **Original colors for this paper**, at the end of the same menu, shows one paper as printed. That choice is remembered per file.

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
The toolbar has Zotero's annotation tools, in Zotero's order: **Highlight text**, **Underline text**, **Add note**, **Add text**, **Select area** and **Draw**, then a color button. Click a tool to pick it; click it again, or press Esc, to put it down.

- **Highlight text** and **Underline text**: with the tool on, drag over text (mouse or Apple Pencil) and it's marked at once, no popup. A selection across two pages makes one annotation per page.
- Without a tool, select text and a bar appears under it: a highlight/underline switch, the colors, a comment button and copy text. Underlines come in every color.
- **Add note** places a sticky note where you click or tap, and opens its comment. Drag a note (mouse, finger or Pencil) to move it.
- **Add text** writes on the page itself: click or tap to place a text box and type. The text is drawn in the tool's color at one of three sizes. Tap it later to edit it in place; drag its grip to move it; its bar has the colors, the sizes and delete. A box you empty is deleted.
- **Select area** saves a figure, table or equation as an image: drag a rectangle around it. It's framed in the tool's color, saved as a PNG of that part of the page in its original colors, and shown in the paper note. It takes a comment like any annotation. Click an area to select it: drag inside it to move it, or drag a corner to resize it, and its image is taken again from the new place. With **Select area** on, a mouse or Pencil can drag any area without selecting it first (a finger needs the area selected, so it can still scroll); start a new area outside the others.
- **Draw** turns on the last drawing tool; its arrow opens the pen, the highlighter, the eraser, the laser pointer and three widths (see Ink).
- Each tool remembers its own color. The color button shows the current tool's color and changes it; for **Add text** it has the text sizes too. It's greyed out with no tool, the eraser or the laser.
- The palette has Zotero's eight colors: yellow, red, green, blue, purple, magenta, orange and gray. You can give each a name (say, yellow = key point, red = question) in settings.
- Click an annotation to change its color or kind, write a comment, copy a link to it, or delete it.
- Cmd/Ctrl-Z and Cmd/Ctrl-Shift-Z undo and redo annotation and ink changes (one history per open PDF, for the current session). On iPad and phones, Undo and Redo buttons sit at the end of the toolbar, and the **Undo annotation change** and **Redo annotation change** commands do the same anywhere.
- The **Highlight selection** and **Underline selection** commands use the tools' colors.

### Annotation list
The toolbar's **Annotations and outline** button opens a sidebar with two tabs. **Annotations** lists every annotation of the paper in reading order, as cards: a bar in its color, its kind, the page, the quote (or the text, or the area's image) and the comment.

- Search the quotes and comments, or show only some colors or kinds with the dots and icons above the list.
- Click a card to jump to its annotation; it flashes.
- A card's **…** button (or a right-click) changes its color, switches highlight and underline, edits its comment or text, copies a link to it, copies it as Markdown, or deletes it.
- **Drag a card into any note**: it drops as Markdown with a link back to that place in the PDF. A highlight or underline becomes a quote callout, a note or text box its text, an area its image, followed by the comment. On iPad, where dragging between panes is unreliable, **Copy as Markdown** does the same.
- **Outline** is the paper's table of contents, as before.

### Paper notes
- The first annotation on a paper creates a short paper note in your notes folder (`Papers/` by default). Its `paper-plus` code block lists every annotation by page, each linking back to its place in the PDF, with area images shown, and updates as you annotate.
- **Copy annotations as markdown** puts the same list on the clipboard, to paste into any note. **Open paper note** opens (or creates) the note for the current PDF.

### Ink
**Draw** holds four tools.

- **Pen** draws with your pen's pressure (a mouse draws an even line). **Highlighter** draws a wide, see-through stroke that doesn't hide the text. Both remember their own color and one of three widths.
- **Eraser** removes every stroke it touches. One drag is one undo step.
- **Laser pointer** leaves a red trail that fades after a moment. Nothing is saved, so it's handy when presenting a paper.
- While a tool is on, the mouse belongs to it: text selection, links and annotation clicks come back when you put the tool down. A tap draws a dot.
- Strokes are stored in PDF coordinates, so they stay sharp and in place at any zoom. In dark pages the highlighter blends so the text stays readable.

### Touch
- Pinch with two fingers to zoom; it centers on your fingers. One finger scrolls, whatever tool is on, except on a note or a selected area, which it drags. A second finger cancels such a drag, so a pinch never moves them.
- Apple Pencil marks text with Highlight and Underline, draws areas and ink, and places notes and text boxes. A palm resting on the screen while you draw doesn't move the page. If the Pencil writes text instead of drawing, turn off Scribble in the iPad's Settings → Apple Pencil.
- Fingers place notes and text boxes with a tap, and select text with the iOS selection handles: the highlight bar appears under the selection and follows it as you drag the handles.
- Rest a finger on a link to preview where it goes (see Citations).
- On a phone the toolbar is a single row that scrolls sideways.

### Library
Paper+ keeps one note per paper, linked to its PDF and its references, so the graph view shows how your papers connect.

- **Import paper** takes an arXiv id or link, a DOI, or a Semantic Scholar paper link. It looks the paper up on Semantic Scholar, arXiv and OpenAlex, saves the PDF to `Papers/pdf/` under the paper's title when a free copy exists (arXiv, or an open-access link), and writes the paper note. If the paper already has a note, the note is filled in instead: only missing fields and sections are added, and your text stays as it is.
  - It also takes any other link to a paper: its PDF, or its page at ACL Anthology, NeurIPS, PMLR, CVF, a journal or a publisher. The paper is found from the page's citation tags, or from the arXiv id, DOI or title in the PDF, and the PDF the link leads to is the one saved. A PDF that can't be matched to a paper is saved and opened without a paper note.
  - OpenReview only lets web browsers in, so its links don't work. Download the PDF in your browser, put it in your vault and run Create note for this PDF, or import the paper by its arXiv id. Pages behind a sign-in or paywall work the same way.
- **Create note for this PDF** does the same for the PDF you have open. It finds the paper from the arXiv id or DOI printed in the PDF, or else by the PDF's title on Semantic Scholar (from its metadata, or the largest text on page 1). A note still named after the PDF file is renamed to the paper's title, and so is a PDF named only by its arXiv id (as arXiv names downloads, and as older versions of Paper+ saved them). Annotations stay with the paper when its PDF is renamed.
- **Refresh references** fills the note's References section from Semantic Scholar. Papers you already have link to their notes. Others get a link to the note they would have (`[[Paper Title]]`, shown as an unresolved link) plus their arXiv or DOI link. When you import one of them later, the links in other notes start working; where the names differ, Paper+ updates the matching lines.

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
status: to-read
tags: ["paper"]
---
## Abstract
## Annotations
(the live annotations block)
## References
%% pp:begin references %% … %% pp:end %%
```

The parts between `%% pp:begin … %%` and `%% pp:end %%` belong to Paper+ and are rewritten only when you run Import, Create note for this PDF or Refresh references. Everything else is yours: write anywhere outside those markers and it is never touched. Paper+ only ever changes notes that have a `pp-key`, and never replaces an existing file. Paper+ 1.1.0 and earlier also wrote AI summaries; an AI Summary section from then stays in its note as it is.

Graph tips: filter with `tag:#paper` to see papers only. Unresolved reference links show papers you cite but haven't imported; turn on **Existing files only** to hide them.

### Export
**Export annotated PDF** (in the command palette, and in a PDF's file menu) writes a copy next to the PDF, `paper.annotated.pdf`, with your highlights, underlines, notes, text boxes, areas and ink saved as standard PDF annotations (text boxes as FreeText, areas as framed Square annotations). Preview, Acrobat, Chrome, Firefox and Obsidian's own viewer show them, and comments appear as the annotations' notes. The original PDF is never changed; exporting again replaces the copy.

- The copy opens in Obsidian's built-in viewer, since its annotations are part of the file. Opened in a Paper+ tab, it shows as a plain PDF: your live annotations and ink stay with the original, so they aren't drawn twice and keep linking to the original.
- PDFs that are encrypted only against editing (common for publisher PDFs) export to an unencrypted copy. PDFs that need a password to open can't be exported.
- Ink keeps its exact shape and width in other readers.

### Sync across devices
Annotations and ink are stored so that iCloud (or any sync that copies whole files) can't lose them:

- Each device writes only its own files, `Papers/_data/<paper>/annotations.<device>.md` and `ink.<device>.md`, so two devices never write the same file.
- Every annotation and stroke carries a timestamp. Paper+ reads all the devices' files for a paper, plus any conflict copies such as `annotations.ipad-7c21 2.md`, and keeps the newest version of each annotation. Deleting an annotation or erasing a stroke writes a deletion marker, so a deletion on one device wins over an older copy on another, including erasing a stroke drawn on the other device.
- When sync brings in another device's file, the open PDF and the paper note update on their own.
- An area's image is saved in `Papers/_data/<paper>/images/`. It's written by the device that made the area, and again by a device that moves or resizes it. The image can always be made again from the PDF, so if two devices change the same area before syncing, the worst case is a conflict copy of the image, never a lost annotation.

The data files are ordinary markdown. Each annotation is a callout with the quoted text (a text box's text, an area's image), your comment and a link back to the PDF, so they stay readable and searchable without the plugin. Ink files hold one line of JSON per stroke in a `pp-ink` code block; the strokes themselves need Paper+ to be seen.

The data folder is hidden in Obsidian's file list; turn on **Show annotation data in the file list** to see it. It's still in the vault (Finder and the Files app show it), it syncs like any note, and it shows again if Paper+ is turned off. To keep it out of search and the graph as well, add it under **Settings → Files and links → Excluded files**; your comments then stop showing up in search.

`<paper>` is the arXiv id when the PDF has one, else a DOI-based name, else the file name.

## Privacy

Paper+ works offline for reading, annotating, ink and export. It goes online only for the features below, only when you use them, and has no telemetry or background requests. It doesn't read or write files outside your vault, and runs no programs. Everything works without an account or payment, and nothing is sent to an AI service.

- Citation lookups (clicking a citation) send the reference text, and the open paper's arXiv id or DOI, to Semantic Scholar and Crossref. Clicking a citation opens the cited paper in your browser; when it can't be matched to an arXiv id, DOI or Semantic Scholar paper, that's a Google Scholar search for the reference text.
- Import, Create note for this PDF and Refresh references send arXiv ids, DOIs and paper titles to arXiv, Semantic Scholar and OpenAlex, and download PDFs from arXiv or the open-access link. Importing a link also downloads that link, and the paper's page at the same site when the link is its PDF. No name, email or other personal information is sent.
- The Semantic Scholar API key (optional) lives in Obsidian's secret storage on each device and never in the plugin's `data.json`, which syncs with your vault. Each device needs the key once.

## Installing

Paper+ needs Obsidian 1.15.1 or later, on a computer, an iPad or a phone (phones untested).

- **From Obsidian:** open Settings → Community plugins, turn off Restricted mode if it's on, choose Browse, and search for **Paper+**. Install it, then enable it. The Install button on its [page in the community directory](https://community.obsidian.md/plugins/paper-plus) does the same.
- **By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/duoan/obsidian-paper-plus/releases/latest) and put them in `<vault>/.obsidian/plugins/paper-plus/`, then turn on Paper+ under Settings → Community plugins.

Each release's files carry signed build provenance: `gh attestation verify main.js --repo duoan/obsidian-paper-plus` checks that a downloaded `main.js` was built by this repository's release workflow.

## Settings

All of these show up in Obsidian's settings search.

- **Open PDFs in Paper+** and **Page color** (follow the theme, white, sepia, green or dark).
- **Citations**: what clicking a citation does (open the cited paper in the browser, or jump to the reference list), whether hovering a link (or resting a finger on it) previews where it goes, and an optional Semantic Scholar API key, which makes lookups faster and more reliable.
- **Library**: the folders for paper notes, PDFs and annotation data.
- **Colors**: the eight-color palette and a name for each color.

## Known limitations

- Citations work best with the PDF's internal links, which LaTeX papers built with `hyperref` and most arXiv PDFs have. Without them, Paper+ finds numbered and author-year citations in the text; other styles (`[BMR+20]`, superscript numbers) stay plain text. Scanned PDFs behave like a plain reader.
- No OCR for scanned PDFs.
- Apple Pencil's double-tap and squeeze aren't available to plugins, so switching to the eraser is done on the toolbar.
- Text boxes can't be added to a page the PDF turns sideways (a landscape table in an appendix, say); use a note there.
- On iPad, scrolling or zooming while typing in a text box ends the edit (what you typed is kept); tap the box to go on. **Edit comment** from the annotation list doesn't bring up the keyboard; tap the comment field.
- If Obsidian quits, or iPadOS closes it, while a PDF is still opening, the marks made on that PDF in that moment are lost. Opening usually takes well under a second.
- Marks made on a PDF you close or leave while it's still opening are saved, but a new paper gets its note only when you next annotate it, and an area gets its image the next time the PDF opens on the same device; until then other devices show the area without its image.
- In an exported PDF, a text box Helvetica can't draw (Chinese, say) has no drawing of its own: the other reader draws it from its text with its own font, and a reader that doesn't do that shows it only as a comment.

## Development

```bash
npm install
npm test          # unit tests (vitest)
npm run lint      # eslint with eslint-plugin-obsidianmd
npm run build     # typecheck + production bundle + scoped CSS
npm run deploy    # build and copy main.js, manifest.json and styles.css into the vault in $PP_VAULT
```

`npm run deploy` copies into `$PP_VAULT/.obsidian/plugins/paper-plus/`. Set `PP_VAULT` to the folder of the vault you test in; there's no default. A vault in iCloud's Obsidian folder (`~/Library/Mobile Documents/iCloud~md~obsidian/Documents/`) also opens on the iPad. Files are copied rather than symlinked because iCloud doesn't sync symlinks.

`npm run deploy:dev` deploys a development build. That build also exposes `app.plugins.plugins["paper-plus"].debugGetPdfjs()`.

The Obsidian CLI is useful while developing (here with a test vault named `Test`):

```bash
obsidian vault=Test plugin:reload id=paper-plus
obsidian vault=Test dev:errors
obsidian vault=Test open path=Papers/pdf/1706.03762.pdf
```

`node scripts/make-sample-pdf.mjs <out.pdf>` writes a small synthetic paper for tests. It has citation links, an outline, a raster image and a References page.

`swift scripts/pdfkit-check.swift <file.pdf> [page out.png]` lists a PDF's annotations as macOS Preview (PDFKit) sees them and can render a page with them, which is how exported copies are checked.

### Layout

| Path | What |
|---|---|
| `src/reader/` | `PaperView` (a `FileView` around pdf.js's `PDFViewer`), toolbar, history, opening redirect |
| `src/theme/` | Page colors: pixel recoloring (dark, sepia, green) that skips image regions, and the toolbar's color menu |
| `src/citations/` | Citation detection, reference-entry extraction, resolving to URLs, click handling, links for citations in PDFs without them |
| `src/net/` | HTTP over Obsidian's `requestUrl` |
| `src/store/` | Per-device record logs: merge (newest wins, deletion markers), vault I/O, shared per-kind stores, device id, paper keys |
| `src/annotations/` | Annotation model, markdown codec, page layer, selection bar, editor, undo history, note block |
| `src/ink/` | Stroke model and codec, outline geometry (perfect-freehand), page layer, tools and pointer input, laser |
| `src/library/` | Paper notes and the knowledge base: import (arXiv, Semantic Scholar, OpenAlex), note template and managed blocks, references and relinking |
| `src/export/` | Annotated PDF export: annotation dictionaries and appearance streams (`@cantoo/pdf-lib`), copy naming |
| `tests/` | Unit tests for the logic modules, with fixtures |

## License

MIT, see [LICENSE](LICENSE). `main.js` bundles third-party packages, including [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0) and [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) (MIT); [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists them with their licenses, which are also appended to `main.js`. The production build (`npm run build`) regenerates both.
