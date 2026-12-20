# iPad checklist

Run this on a real iPad before a release that changes how Paper+ behaves there (iPad support came in 1.2.0). Each step says what should happen. Note anything that doesn't, with the step's number.

## Setup

- [ ] 0.1 Pick the vault to test in. It must be in iCloud Drive's Obsidian folder, the only place Obsidian on iPad opens vaults from.
- [ ] 0.2 On the Mac, with `PP_VAULT` set to that vault's folder, run `npm run deploy` in Paper+, then turn Paper+ on in the vault.
- [ ] 0.3 The vault needs papers. Import two or three with **Import paper** (for example arXiv `1706.03762`), and add one older or publisher PDF without links of its own, for 2.8.
- [ ] 0.4 On the iPad, let iCloud finish syncing, then open the vault in Obsidian. Settings → Community plugins lists Paper+ and it's on.
- [ ] 0.5 Write down the iPadOS version (Settings → General → About) and the Obsidian version.
- [ ] 0.6 Open Paper+'s settings, in portrait and in landscape. Under Highlight colors, the explanation is a row of its own, and the eight color swatches and name fields line up in one column. No setting's name and description are squeezed by its control: Clicking a citation's dropdown reads Open in browser / Jump to references and leaves its text room.

## iPad

### Reading
- [ ] 1.1 Open a PDF in `Papers/pdf`. It opens in Paper+, not in Obsidian's own viewer.
- [ ] 1.2 Tap the page color button: its menu opens under it, with a dot for each color. Pick sepia, green, dark and white in turn: the pages change, and photos and plots keep their colors. **Original colors for this paper** shows the page as printed. On Follow theme, switching Obsidian to dark mode turns the pages dark.
- [ ] 1.3 The toolbar fits in one row in portrait and landscape, and in Split View.
- [ ] 1.4 Search, fit width, back and forward work.

### Opening and saving
Use a test PDF for these (`node scripts/make-sample-pdf.mjs "<vault>/<folder>/<name>.pdf"` on the Mac), not your own papers, and trash it afterwards with its note and `Papers/_data/<name>/`.
- [ ] 1.5 Open a paper, then switch to the test PDF and, the moment its first page shows, draw 10 Pencil strokes. Close the tab at once and open the PDF again: all 10 strokes are there, and no notice shows. (1.2.2)
- [ ] 1.6 On the test PDF, before it has a note, highlight a line; within a few seconds of "Created paper note", highlight another. `Papers/` has one note for it, and none ending in " 2". (1.2.2)
- [ ] 1.7 Mark the test PDF, close its tab and open it again at once, while it's still saving: every mark is there, and no "couldn't save" notice shows. (1.2.1)
- [ ] 1.8 Close a Paper+ tab and at once open another PDF: its first page shows within a second or two, never "Failed to open" or an empty tab. (1.2.1)

### Touch
- [ ] 2.1 One finger scrolls; two fingers pinch to zoom, centered between the fingers. The pages are sharp again after a moment.
- [ ] 2.2 With no tool on, long-press a word: iOS selects it and the bar appears under it. Drag the handles: the bar follows. Switch the bar to underline and pick green: it's underlined in green. Switch back and pick yellow on another word: it's highlighted. Each tap on the bar acts exactly once, with a finger and with the Pencil. Its comment button opens the editor with the keyboard up; its Copy text puts the words on the clipboard (paste them into a note).
- [ ] 2.3 Tap a highlight: its editor opens; write a comment, close, tap again: the comment is there.
- [ ] 2.4 Tap a citation like `[12]`: the cited paper opens in the browser (or the reader jumps to the reference list, if that's the setting).
- [ ] 2.5 Rest a finger on a citation for half a second: the preview of the reference opens, with no iOS link menu, and the link doesn't lift off the page as if to be dragged. Lift the finger: it stays. Scroll inside it. Tap elsewhere: it closes.
- [ ] 2.6 Rest a finger on a citation, then tap the same citation within a second of the preview opening: the link is followed.
- [ ] 2.7 Long-press a figure or section link: the preview shows the figure or section.
- [ ] 2.8 Open a PDF without links of its own (an older or publisher PDF), where Paper+ turns the citations it finds in the text into links. A long press on one of them previews it too, and no text gets selected.

### Annotation tools
- [ ] 3.1 The toolbar shows Highlight text, Underline text, Add note, Add text, Select area, Draw with its arrow, and a color button. Each is a clear icon with room to tap; nothing is squeezed or cut off, in portrait and landscape.
- [ ] 3.2 Pick Highlight text. The color button shows its color. Tap the color button: a menu of eight colors opens under it, with a check on the current one. Pick blue: the button turns blue. Pick Underline text: the button shows underline's own color, not blue.
- [ ] 3.3 With Highlight text on, drag the Pencil over a line of text: it's highlighted at once, with no bar. One finger still scrolls. With Underline text on, the Pencil underlines. A Pencil drag over blank margin marks nothing.
- [ ] 3.4 Pick Add note and tap the page with a finger: a note appears and its comment opens. Do the same with the Pencil. Drag a note with a finger, then with the Pencil: it follows and stays where it's dropped, and no comment opens. Tap it without moving: its comment opens.
- [ ] 3.5 Pick Add text and tap the page: a box appears with the keyboard up. Type a line with Chinese in it, press return, type a second line. Tap outside: the text stays on the page in the tool's color. Tap it: it opens again for editing. In its bar, pick L and red: the text grows and turns red, on the first tap. Drag its grip: the box moves, and stops at the page's edge. The bar's delete removes the box. Near the page's right margin the whole bar stays on screen.
- [ ] 3.6 Open a text box, delete all its text, tap outside: the box is gone.
- [ ] 3.6a Open a text box, type a few words, and switch to another app without tapping outside. Swipe Obsidian away in the app switcher, then open it again: the words are on the page. Do the same with a comment typed into a highlight's editor: the comment is kept.
- [ ] 3.7 Pick Select area and drag the Pencil around a figure: a dashed rectangle follows the Pencil; on lifting it, the figure gets a colored frame and its editor shows the figure's image. Write a comment. The paper note shows the image.
- [ ] 3.7a Tap the area with no tool on: corner handles appear. Drag inside it with a finger: it moves. Drag a corner: it grows or shrinks. The editor's image (tap it again) and the list's card show the new region. Tap elsewhere: the handles go. With no area selected, a finger on an area scrolls the page.
- [ ] 3.7b Make a new area, then right away swipe a finger up from inside it: the page scrolls, the area stays put (a new area isn't selected until tapped). Tap the area to select it, then pinch to zoom with one finger starting on it: the page zooms and the area doesn't move.
- [ ] 3.7c Drag an area from one corner of a page to the opposite one, right at the page's edges: the dashed rectangle stays under the Pencil all the way, and the saved image reaches the page's edges.
- [ ] 3.7d Highlight a sentence inside a figure, then frame the figure with an area. Tap the highlighted words: the highlight's editor opens, not the area's. Tap a blank part of the figure: the area's opens.
- [ ] 3.7e On a landscape page (a rotated table in an appendix, if the paper has one), frame part of it: the image in the editor and the paper note is upright, as the page is shown. Pick Add text and tap that page: a notice says text boxes can't go there, and no box appears.
- [ ] 3.8 Tap the Draw arrow: the menu has Pen, Highlighter, Eraser, Laser pointer and three widths. Pick Pen. The Pencil draws, thicker when pressed harder. One finger still scrolls; two fingers still zoom.
- [ ] 3.9 Rest your palm on the screen while drawing: the page doesn't move, and the palm doesn't draw.
- [ ] 3.10 With the pen on, resting the Pencil on a link draws and opens no preview. A finger on the same link previews it.
- [ ] 3.11 The highlighter, the eraser (one drag erases what it touches) and the laser work with the Pencil. With the eraser or laser on, the color button is greyed out.
- [ ] 3.12 The Pencil doesn't write text into the page (Scribble). If it does, turn off Scribble in Settings → Apple Pencil and note it.
- [ ] 3.13 Without a keyboard: the toolbar ends with Undo and Redo, greyed out until there's something to undo. Make a highlight, draw a stroke, delete a note: Undo takes them back one at a time, Redo puts them back. With a keyboard attached, Cmd-Z and Cmd-Shift-Z do the same.

### Annotation list
- [ ] 4.1 Tap the Annotations and outline button: the sidebar opens on Annotations, with a card for every annotation made above, in page order, each with its color bar and page. The area's card shows its image; the text box's card shows its text.
- [ ] 4.2 Type a word from one quote in the search box: only that card stays. Clear it. Tap a color dot, then a kind icon: the list narrows to match; tap them again to undo.
- [ ] 4.3 Tap a card: the reader jumps to that annotation and it flashes.
- [ ] 4.4 Tap a card's "…": the menu shows the colors, highlight and underline (for those two kinds), edit comment, copy link, copy as Markdown and delete. Copy as Markdown, then paste into a note: a quote callout with a link; tap the link: the PDF opens at that annotation.
- [ ] 4.5 Edit comment from the menu: the editor opens on the page. Delete from the menu: the card and the annotation go; Undo in the toolbar (or Cmd-Z) brings both back. Delete a text box from the list while it's open for editing, then tap outside: it stays deleted.
- [ ] 4.6 The Outline tab lists the paper's sections; tapping one jumps there.

### Sync and export
- [ ] 5.1 With the Mac's Obsidian closed, highlight and draw on a paper on the iPad. On the Mac, highlight and draw on the same paper offline. Bring both online: each device shows all the annotations and strokes, and none is lost.
- [ ] 5.2 Erase on the iPad a stroke drawn on the Mac: it's gone on the Mac too after sync.
- [ ] 5.2a Change Page color on the Mac. After sync the iPad shows it, and changing a tool's color on the iPad then doesn't put the Mac's old settings back.
- [ ] 5.3 Make an area on the Mac; after sync, the iPad shows its frame and, in the list and the paper note, its image.
- [ ] 5.4 Export annotated PDF on the iPad: the copy is written next to the PDF and opens in Obsidian's viewer with the annotations, text boxes and area frames.


### iPhone (optional, same vault)
- [ ] 6.1 Paper+ loads and a PDF opens; one finger scrolls and a pinch zooms. The toolbar is one row that scrolls sideways, and every tool can be reached. Long-press a word, then highlight from the bar. A crash, a reload, or a PDF that won't open blocks the release.

## Record

- iPadOS version:
- Obsidian version (iPad / Mac):
- Steps that didn't do what they say:
