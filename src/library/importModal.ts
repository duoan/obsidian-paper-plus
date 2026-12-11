import { Modal, Setting, TextComponent, type App } from "obsidian";
import { S } from "../strings";
import { parseImportInput, type ImportRef } from "./importInput";
import { isLink } from "./linkImport";

/** What to import: a paper by its id, or whatever a web link leads to. */
export type ImportRequest = { ref: ImportRef } | { link: string };

/** Asks for an arXiv id/link, DOI, Semantic Scholar link or any other link to a paper; Enter imports. */
export class ImportModal extends Modal {
  constructor(
    app: App,
    private readonly onSubmit: (request: ImportRequest, input: string) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    this.modalEl.addClass("pp-modal");
    this.setTitle(S.importTitle);
    this.contentEl.createEl("p", { text: S.importDesc, cls: "setting-item-description" });
    const text = new TextComponent(this.contentEl).setPlaceholder(S.importPlaceholder);
    text.inputEl.addClass("pp-import-input");
    const error = this.contentEl.createDiv({ cls: "pp-import-error" });
    const submit = (): void => {
      const input = text.getValue().trim();
      const ref = parseImportInput(input);
      if (!ref && !isLink(input)) {
        error.setText(S.importInvalid);
        return;
      }
      this.close();
      this.onSubmit(ref ? { ref } : { link: input }, input);
    };
    text.inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        submit();
      }
    });
    text.onChange(() => error.setText(""));
    new Setting(this.contentEl).addButton((b) => b.setButtonText(S.importButton).setCta().onClick(submit));
    window.setTimeout(() => text.inputEl.focus(), 0);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
