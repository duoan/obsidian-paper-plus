# Hide the annotation data folder — design (short)

**Intent.** People who keep a tidy vault shouldn't find a folder they didn't make (`Papers/_data`) in Obsidian's file list. The data must still sync between Mac and iPad and stay readable without the plugin.

**Approaches** (chosen in conversation, 2026-12-13):
- **A. Keep the Markdown files, hide the folder in Obsidian** — chosen. Syncs with iCloud and Obsidian Sync as today, changes from another device still show live, and the folder comes back if the plugin is turned off or removed. Cost: Finder and the iOS Files app still show it; hiding relies on the file list's markup, not a public API.
- B. A dot folder (`.paper-plus/`): invisible everywhere, but Obsidian Sync doesn't sync dot folders, Obsidian sends no change events for them (another device's annotations wouldn't appear live), and the data is locked away after uninstalling. Rejected: it works against the iPad plan.
- C. Inside the paper note or the PDF: two devices would write one file, so iCloud keeps one copy and drops the other. Rejected.

**Goals.** The data folder (the **Annotation data folder** setting, default `Papers/_data`) doesn't appear in the file list, by default, on desktop and (later) iPad.
**Non-goals.** Hiding it from search, graph and the quick switcher: Obsidian has no public API for its **Excluded files** list, and it's the user's setting. The README tells them how to add the folder there.
**Anti-goals.** Moving or renaming existing data; changing any Obsidian setting on the user's behalf; hiding anything except that one folder.

**Constraints.** No `<style>` elements (the directory's lint forbids them), so the folder's file-list entry gets a class and `styles.css` hides that class. Only public API plus the file list's DOM (`.nav-folder` with a `.nav-folder-title[data-path]` child).

**Decided.**
- A toggle under Library: **Show annotation data in the file list**, off by default.
- Applies to every file list that's open or opens later, follows changes of the data folder setting, and is undone when the plugin unloads (the folder reappears).

**Left to the builder.** How the file list is watched (it re-renders entries when folders open, files change, or it's reopened); setting and string wording; README wording.
