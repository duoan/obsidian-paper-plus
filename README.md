# Paper Plus

An Obsidian plugin for reading academic papers. It has its own PDF reader built on [pdf.js](https://mozilla.github.io/pdf.js/), and targets Obsidian on macOS and iPadOS.

## Features

### Reader
- Paper Plus opens PDFs in place of Obsidian's built-in viewer. You can turn this off in settings. The file menu has **Open in Paper Plus** and **Open in default PDF viewer**.
- Scrolling, pinch and zoom, fit width, page numbers, search, outline, and text selection.
- Back and forward buttons move between places you jumped to with links or the outline.
- Deep links like `[[paper.pdf#page=5]]` open on that page.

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

## Privacy

- Citation lookups send the reference text, and the open paper's arXiv id or DOI, to Semantic Scholar and Crossref. Nothing else is sent.
- A Semantic Scholar API key is optional. Keys live in Obsidian's secret storage on each device and never in the plugin's `data.json`, which syncs with your vault.

## Known limitations

- Citation detection needs the PDF's internal links. LaTeX papers built with `hyperref` have them, as do most arXiv PDFs. Scanned PDFs, and PDFs without links, behave like a plain reader.
- No OCR for scanned PDFs.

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
| `tests/` | Unit tests for the logic modules, with fixtures |

## License

MIT
