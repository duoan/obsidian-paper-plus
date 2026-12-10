# Paper Plus

An Obsidian plugin for reading academic papers. It has its own PDF reader built on [pdf.js](https://mozilla.github.io/pdf.js/), and targets Obsidian on macOS and iPadOS.

## Features

### Reader
- Paper Plus opens PDFs in place of Obsidian's built-in viewer. You can turn this off in settings. The file menu has **Open in Paper Plus** and **Open in default PDF viewer**.
- Scrolling, zoom (trackpad pinch or Cmd/Ctrl-scroll), fit width, page numbers, search (Cmd/Ctrl-F), outline, and text selection.
- Each tab reopens on the page you were reading.
- Back and forward buttons move between places you jumped to with links or the outline.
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
- Cmd/Ctrl-click jumps to the reference list instead. You can swap the two in settings.
- Hovering a citation (or long-pressing it on iPad) shows a card with the reference, title, authors, year and abstract. The card has **Open in browser** and **Go to reference** buttons.
- Figure, section, equation and appendix links jump as usual, including ones that come after the reference list.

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

### Sync across devices
Annotations and ink are stored so that iCloud (or any sync that copies whole files) can't lose them:

- Each device writes only its own files, `Papers/_data/<paper>/annotations.<device>.md` and `ink.<device>.md`, so two devices never write the same file.
- Every annotation and stroke carries a timestamp. Paper Plus reads all the devices' files for a paper, plus any conflict copies such as `annotations.ipad-7c21 2.md`, and keeps the newest version of each annotation. Deleting an annotation or erasing a stroke writes a deletion marker, so a deletion on one device wins over an older copy on another, including erasing a stroke drawn on the other device.
- When sync brings in another device's file, the open PDF and the paper note update on their own.

The data files are ordinary markdown. Each annotation is a callout with the quoted text, your comment and a link back to the PDF, so they stay readable and searchable without the plugin. Ink files hold one line of JSON per stroke in a `pp-ink` code block; the strokes themselves need Paper Plus to be seen. To keep them out of the graph, add `-path:Papers/_data` to the graph view's search filter.

`<paper>` is the arXiv id when the PDF has one, else a DOI-based name, else the file name.

## Privacy

- Citation lookups send the reference text, and the open paper's arXiv id or DOI, to Semantic Scholar and Crossref. Nothing else is sent.
- A Semantic Scholar API key is optional. Keys live in Obsidian's secret storage on each device and never in the plugin's `data.json`, which syncs with your vault.

## Known limitations

- Citation detection needs the PDF's internal links. LaTeX papers built with `hyperref` have them, as do most arXiv PDFs. Scanned PDFs, and PDFs without links, behave like a plain reader.
- No OCR for scanned PDFs.
- On iPad, Apple Pencil drawing (and keeping fingers for scrolling) comes with the iPad adaptation; until then the ink tools are tuned for mouse and trackpad.

## Development

```bash
npm install
npm test          # unit tests (vitest)
npm run lint      # eslint with eslint-plugin-obsidianmd
npm run build     # typecheck + production bundle + scoped CSS
npm run deploy    # build and copy main.js, manifest.json and styles.css into the test vault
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

### Layout

| Path | What |
|---|---|
| `src/reader/` | `PaperView` (a `FileView` around pdf.js's `PDFViewer`), toolbar, history, opening redirect |
| `src/theme/` | Dark pages: pixel recoloring that skips image regions |
| `src/citations/` | Citation detection, reference-entry extraction, resolving to URLs, click handling, preview card |
| `src/net/` | HTTP over Obsidian's `requestUrl` |
| `src/store/` | Per-device record logs: merge (newest wins, deletion markers), vault I/O, shared per-kind stores, device id, paper keys |
| `src/annotations/` | Annotation model, markdown codec, page layer, selection bar, editor, undo history, note block |
| `src/ink/` | Stroke model and codec, outline geometry (perfect-freehand), page layer, tools and pointer input, laser |
| `src/library/` | Paper notes: finding, creating, file names |
| `tests/` | Unit tests for the logic modules, with fixtures |

## License

MIT
