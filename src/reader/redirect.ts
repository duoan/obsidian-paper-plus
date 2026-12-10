import { around } from "monkey-around";
import { TFile, WorkspaceLeaf, type ViewState } from "obsidian";
import type PaperPlusPlugin from "../main";
import { VIEW_TYPE } from "./viewType";

/** Leaves allowed to open the next PDF in Obsidian's built-in viewer (one-shot). */
const bypass = new WeakSet<WorkspaceLeaf>();

export function shouldRedirect(viewState: { type: string }, enabled: boolean, bypassed: boolean): boolean {
  return viewState.type === "pdf" && enabled && !bypassed;
}

/**
 * `.pdf` belongs to Obsidian core, so registerExtensions(["pdf"]) throws. Instead, rewrite
 * `setViewState({type: "pdf"})` to our view. eState (which carries `#page=` subpaths) passes through untouched.
 */
export function installOpenRedirect(plugin: PaperPlusPlugin): void {
  const uninstall = around(WorkspaceLeaf.prototype, {
    setViewState(next) {
      return function (this: WorkspaceLeaf, viewState: ViewState, eState?: unknown) {
        const bypassed = viewState.type === "pdf" && bypass.delete(this);
        // On a runtime our pdf.js can't run on, leave PDFs to Obsidian's own viewer.
        const enabled = plugin.settings.openPdfsInPaperPlus && plugin.missingFeatures.length === 0;
        if (shouldRedirect(viewState, enabled, bypassed)) {
          viewState = { ...viewState, type: VIEW_TYPE };
        }
        return next.call(this, viewState, eState);
      };
    },
  });
  plugin.register(uninstall);
}

export async function openWithDefaultViewer(leaf: WorkspaceLeaf, file: TFile): Promise<void> {
  bypass.add(leaf);
  await leaf.setViewState({ type: "pdf", state: { file: file.path }, active: true });
}
