# iPad checklist

Run this before the release that brings iPad support (Paper+ 1.2.0). Each step says what should happen. Note anything that doesn't, with the step's number.

## Setup

- [ ] 0.1 Pick the vault to test in. It must be in iCloud Drive's Obsidian folder, the only place Obsidian on iPad opens vaults from.
- [ ] 0.2 On the Mac, with `PP_VAULT` set to that vault's folder, run `npm run deploy:mobile` in Paper+ (the deployed manifest says `isDesktopOnly: false`) and `npm run deploy` in Paper+ Agents, then turn both on in the vault.
- [ ] 0.3 The vault needs papers. Import two or three with **Import paper** (for example arXiv `1706.03762`), and add one older or publisher PDF without links of its own, for 2.8.
- [ ] 0.4 On the iPad, let iCloud finish syncing, then open the vault in Obsidian. Settings → Community plugins lists Paper+ and it's on. Paper+ Agents isn't offered on the iPad.
- [ ] 0.5 Write down the iPadOS version (Settings → General → About) and the Obsidian version.

## iPad

### Reading
- [ ] 1.1 Open a PDF in `Papers/pdf`. It opens in Paper+, not in Obsidian's own viewer.
- [ ] 1.2 Switch Obsidian to dark mode. The pages turn dark; photos and plots keep their colors. The toolbar's original-colors button shows the page as printed.
- [ ] 1.3 The toolbar fits in one row in portrait and landscape, and in Split View.
- [ ] 1.4 Search, the outline, fit width, back and forward work.

### Touch
- [ ] 2.1 One finger scrolls; two fingers pinch to zoom, centered between the fingers. The pages are sharp again after a moment.
- [ ] 2.2 Long-press a word: iOS selects it and the highlight bar appears under it. Drag the handles: the bar follows. Pick a color: it's highlighted.
- [ ] 2.3 Tap a highlight: its editor opens; write a comment, close, tap again: the comment is there.
- [ ] 2.4 Tap a citation like `[12]`: the cited paper opens in the browser (or the reader jumps to the reference list, if that's the setting).
- [ ] 2.5 Rest a finger on a citation for half a second: the preview of the reference opens, with no iOS link menu, and the link doesn't lift off the page as if to be dragged. Lift the finger: it stays. Scroll inside it. Tap elsewhere: it closes.
- [ ] 2.6 Rest a finger on a citation, then tap the same citation within a second of the preview opening: the link is followed.
- [ ] 2.7 Long-press a figure or section link: the preview shows the figure or section.
- [ ] 2.8 Open a PDF without links of its own (an older or publisher PDF), where Paper+ turns the citations it finds in the text into links. A long press on one of them previews it too, and no text gets selected.

### Ink
- [ ] 3.1 Pick the pen. The Pencil draws, thicker when pressed harder. One finger still scrolls; two fingers still zoom.
- [ ] 3.2 Rest your palm on the screen while drawing: the page doesn't move, and the palm doesn't draw.
- [ ] 3.3 With the pen on, resting the Pencil on a link draws and opens no preview. A finger on the same link previews it.
- [ ] 3.4 The highlighter, the eraser (one drag erases what it touches) and the laser work with the Pencil.
- [ ] 3.5 The Pencil doesn't write text (Scribble). If it does, turn off Scribble in Settings → Apple Pencil and note it.
- [ ] 3.6 With a keyboard attached, Cmd-Z and Cmd-Shift-Z undo and redo strokes. (There are no undo buttons; without a keyboard, the eraser is the way back.)

### Summaries
- [ ] 4.1 Settings → Paper+ → AI summary shows no agent rows. "Summarize with" offers automatic (Claude API key) and Claude API key.
- [ ] 4.2 With the Claude API key set on the iPad, run Generate summary on a paper note: the summary and keywords are written. This spends from the API account, about $0.20–0.40.
- [ ] 4.3 If the Mac's settings choose an agent (e.g. Claude Code), Generate summary on the iPad uses the key and says Claude Code isn't available on this device.

### Sync and export
- [ ] 5.1 With the Mac's Obsidian closed, highlight and draw on a paper on the iPad. On the Mac, highlight and draw on the same paper offline. Bring both online: each device shows all the annotations and strokes, and none is lost.
- [ ] 5.2 Erase on the iPad a stroke drawn on the Mac: it's gone on the Mac too after sync.
- [ ] 5.3 Export annotated PDF on the iPad: the copy is written next to the PDF and opens in Obsidian's viewer with the annotations.

## Mac with both plugins

- [ ] 6.1 Turn on Paper+ Agents. Paper+'s settings show the agents in "Summarize with" and the agent rows.
- [ ] 6.2 Turn Paper+ off and on again: the agents are still offered. Restart Obsidian: the same.
- [ ] 6.3 Turn Paper+ Agents off: Paper+'s settings say to install it, at once. Generate summary with an agent chosen says the same and doesn't fall back to the key.
- [ ] 6.4 Your call, since it spends from your account: Generate summary with Claude Code (or Codex, Antigravity) on a real paper. The summary is written; no `paper-plus-*` folder is left in the temp folder.

## Record

- iPadOS version:
- Obsidian version (iPad / Mac):
- Steps that didn't do what they say:
