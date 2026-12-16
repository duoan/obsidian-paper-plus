import { S } from "../strings";

export type SidebarTab = "annotations" | "outline";

/** The reader's left sidebar: Annotations and Outline tabs (Annotations first, as in Zotero). */
export class Sidebar {
  readonly annotationsEl: HTMLDivElement;
  readonly outlineEl: HTMLDivElement;
  tab: SidebarTab = "annotations";
  private readonly tabs: Record<SidebarTab, HTMLDivElement>;
  private readonly panels: Record<SidebarTab, HTMLDivElement>;
  private readonly listeners = new Set<() => void>();

  constructor(
    readonly el: HTMLElement,
    /** Gets the "has-outline" class while the sidebar is open. */
    private readonly body: HTMLElement,
  ) {
    const bar = el.createDiv({ cls: "pp-sidebar-tabs", attr: { role: "tablist" } });
    const tab = (id: SidebarTab, label: string): HTMLDivElement => {
      const t = bar.createDiv({ cls: "pp-sidebar-tab", text: label, attr: { role: "tab", tabindex: "0" } });
      t.addEventListener("click", () => this.show(id));
      t.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.show(id);
        }
      });
      return t;
    };
    this.tabs = { annotations: tab("annotations", S.sidebarAnnotations), outline: tab("outline", S.toolbarOutline) };
    this.annotationsEl = el.createDiv({ cls: "pp-sidebar-panel pp-annotation-panel", attr: { role: "tabpanel" } });
    this.outlineEl = el.createDiv({ cls: "pp-sidebar-panel pp-outline-panel", attr: { role: "tabpanel" } });
    this.panels = { annotations: this.annotationsEl, outline: this.outlineEl };
    this.show("annotations");
  }

  isOpen(): boolean {
    return this.body.hasClass("has-outline");
  }

  /** Open or close it; returns whether it's open now. */
  toggle(): boolean {
    const open = !this.isOpen();
    this.body.toggleClass("has-outline", open);
    if (open) this.notify();
    return open;
  }

  show(tab: SidebarTab): void {
    this.tab = tab;
    for (const id of ["annotations", "outline"] as const) {
      this.tabs[id].toggleClass("is-active", id === tab);
      this.tabs[id].setAttr("aria-selected", String(id === tab));
      this.panels[id].toggleClass("is-active", id === tab);
    }
    this.notify();
  }

  /** Told when it opens or switches tabs. */
  onShow(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }
}
