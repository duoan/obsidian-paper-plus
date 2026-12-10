import { FileView, type TFile, type WorkspaceLeaf } from "obsidian";
import { S } from "../strings";
import { openWithDefaultViewer } from "./redirect";
import { VIEW_TYPE } from "./viewType";

/** Stands in for PaperView on a runtime too old for our pdf.js build, pointing to Obsidian's viewer. */
export class UnsupportedPaperView extends FileView {
  constructor(
    leaf: WorkspaceLeaf,
    private readonly missing: string[],
  ) {
    super(leaf);
    this.navigation = true;
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getIcon(): string {
    return "book-open";
  }

  async onLoadFile(file: TFile): Promise<void> {
    this.contentEl.empty();
    const box = this.contentEl.createDiv({ cls: "pp-unsupported" });
    box.createEl("p", { text: S.unsupportedMessage });
    box.createEl("p", { cls: "pp-unsupported-detail", text: this.missing.join(", ") });
    const button = box.createEl("button", { cls: "mod-cta", text: S.unsupportedOpenDefault });
    button.addEventListener("click", () => void openWithDefaultViewer(this.leaf, file));
  }

  async onUnloadFile(): Promise<void> {
    this.contentEl.empty();
  }
}
