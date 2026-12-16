# Zotero-style annotation tools — design

Approved by the user on 2026-12-15 ("开工").

## Why

On the iPad checklist run the user found the color choices invisible (fixed in 1a7c888: Obsidian pads plain buttons
on iPad) and the tools wrong for how they read: they want Zotero's set — highlight text, underline text, note,
add text, select area, draw — and want Paper+ to do better than Zotero. Annotations are read back in the PDF and
used in Obsidian notes.

## Goals

- The reader toolbar has Zotero's tools in Zotero's order: Highlight, Underline, Note, Text, Area, Draw▾, then one
  color button.
- Each tool remembers its own color (Zotero shares one color across tools). The color button shows and sets the
  active tool's color; it's disabled when the active tool has none (no tool, eraser, laser).
- The palette grows from 5 to Zotero's 8 colors: yellow #ffd400, red #ff6666, green #5fb236, blue #2ea8e5,
  purple #a28ae5, magenta #e56eee, orange #f19837, gray #aaaaaa. Names stay editable in settings.
- Highlight and Underline as tools: with the tool on, a mouse or Pencil drag over text marks it at once, no popup.
  Fingers keep scrolling. Without a tool, selecting text still shows the floating bar, which now has a
  highlight/underline toggle in front of the colors, so underline gets every color.
- Note: tap or click places a sticky note in the note tool's color and opens its comment.
- Text: tap or click places a text box written on the page (Zotero's "Add text"): the text itself is drawn in the
  tool's color at one of three sizes. Tap it to edit inline; a grip moves it; colors, size and delete in its bar.
  An emptied box is deleted.
- Area: a mouse or Pencil drag draws a rectangle (figure, table, equation). It's drawn as a colored frame, saved as
  a PNG of the page region in original colors, and shown in the paper note's annotation summary. It takes a
  comment.
- Draw▾: the draw button turns on the last drawing tool; its chevron opens a menu with Pen, Highlighter (freehand),
  Eraser, Laser pointer and the three widths.
- Annotation list ("better than Zotero"): the left sidebar gets two tabs, Annotations and Outline. Annotations lists
  every annotation of the paper top to bottom: color bar, kind icon, page, quote / text / image, comment. Search box;
  filter by color and by kind. Click jumps to it and flashes it. Its "…" button (and right-click on Mac) opens: the
  colors, highlight⇄underline, edit comment, copy link, copy as markdown, delete.
- Drag into any note: dragging a card into an Obsidian note inserts it as markdown — quote (or the image embed, or
  the text) with a link back to that place in the PDF, and the comment. Zotero can only drop into its own notes.
  On iPad, where dragging between panes is unreliable, "copy as markdown" in the "…" menu does the same.
- Export annotated PDF writes text boxes as FreeText and areas as Square annotations.

## Non-goals

- Editing an area's image itself (cropping, drawing on it). Moving and resizing the area were added after the first
  round of feedback; the image is cut again from the PDF.
- Tags on annotations, multi-select in the list, rotating text boxes (Zotero has these; later if wanted).
- Finger drawing: fingers scroll and zoom, as before. Taps (note, text) work with fingers.

## Anti-goals

- Annotations from 1.1.0 change or get lost. Older records stay valid; new kinds are skipped by older Paper+
  versions, which only ever write their own records.
- Visible clutter in the vault: area images live in the hidden data folder (`<dataFolder>/<paperKey>/images/`).
- Breaking the iCloud rule that a device only writes its own files, for anything that can't be made again. Area
  images are the one exception: the device that makes, moves or resizes an area writes its image, which is always
  cut again from the PDF, so a sync conflict costs at most a conflict copy of a derivable image.

## Constraints

- Obsidian public API only; iPad (no Node); mobile buttons need `padding: 0` against Obsidian's tablet button rule.
- Data stays markdown: text and area records live in the same annotation log files, with the area image embedded in
  the callout so the files stay readable without Paper+.

## Approaches considered

- Area images as PNG files (chosen) vs. rendering regions on the fly in the note block: files embed anywhere in
  Obsidian and survive uninstalling Paper+; on-the-fly would add nothing to the vault but only works inside Paper+'s
  own block.
- One shared color (Zotero) vs. per-tool colors (chosen): per-tool keeps a blue pen and yellow highlights without
  switching back and forth.
- Annotation list in its own pane vs. a tab beside the outline in the reader's sidebar (chosen): the same place as
  Zotero, and one toggle.

## Data

`Annotation.kind` adds `"text"` and `"image"`.
- text: `rects[0]` is the box in PDF space (top-left anchored; height is re-measured when editing ends), the text is
  `comment`, and `fontSize` (PDF points) is new.
- image: `rects[0]` is the area; the image is `<dataFolder>/<paperKey>/images/<id>.png`; `comment` optional.

Settings: palette of 8; `toolColors` (palette index per highlight, underline, note, text, area; defaults yellow,
red, yellow, red, blue); `textSize` (0–2); `selectionKind` (highlight | underline); `drawTool` (last of pen,
highlighter, eraser, laser).

## Left to the builder

Exact icons, spacing, the PNG resolution (about 200 dpi, capped), FreeText appearance details, how the list virtualizes
(not needed below a few hundred annotations).
