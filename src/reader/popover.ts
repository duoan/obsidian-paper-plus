import { setIcon } from "obsidian";
import { setToolIcon } from "./icons";
import { popoverPosition } from "./popoverPosition";

export interface PopoverItem {
  label: string;
  /** A dot of this color in front of the label. */
  swatch?: string;
  /** An icon in front of the label (Obsidian's, or Paper+'s "pp-" ones). */
  icon?: string;
  checked?: boolean;
  onClick: () => void;
}

let open: { el: HTMLElement; close: () => void } | null = null;

/** Close the open popover, if any. */
export function closePopover(): void {
  open?.close();
}

/**
 * A small menu of Paper+'s own under a toolbar button. Obsidian's Menu becomes the system menu on macOS, which shows
 * neither color dots nor Paper+'s icons; this looks the same on Mac and iPad. Sections are separated by a line.
 */
export function showPopover(host: HTMLElement, anchor: HTMLElement, sections: PopoverItem[][]): void {
  const reopen = open?.el.dataset.anchor === anchor.dataset.ppPopoverId && open !== null;
  closePopover();
  if (reopen) return; // a second click on the same button closes it
  const id = anchor.dataset.ppPopoverId ?? String(Math.random()).slice(2);
  anchor.dataset.ppPopoverId = id;
  const el = host.createDiv({ cls: "pp-popover", attr: { role: "menu", "data-anchor": id } });
  sections.forEach((items, i) => {
    if (i > 0) el.createDiv({ cls: "pp-popover-sep" });
    for (const item of items) {
      const row = el.createEl("button", { cls: "pp-popover-item", attr: { role: "menuitemradio", "aria-checked": String(!!item.checked) } });
      if (item.swatch) row.createDiv({ cls: "pp-popover-swatch" }).setCssProps({ "--pp-c": item.swatch });
      else if (item.icon) setToolIcon(row.createDiv({ cls: "pp-popover-icon" }), item.icon);
      row.createSpan({ cls: "pp-popover-label", text: item.label });
      const check = row.createDiv({ cls: "pp-popover-check" });
      if (item.checked) setIcon(check, "check");
      row.addEventListener("click", () => {
        closePopover();
        item.onClick();
      });
    }
  });
  const h = host.getBoundingClientRect();
  const pos = popoverPosition(anchor.getBoundingClientRect(), h, { width: el.offsetWidth, height: el.offsetHeight });
  el.setCssProps({ "--pp-pop-left": `${pos.left}px`, "--pp-pop-top": `${pos.top}px` });

  const doc = host.doc;
  const onDown = (e: PointerEvent): void => {
    const target = e.target as Node | null;
    if (!el.contains(target) && !anchor.contains(target)) closePopover();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") closePopover();
  };
  doc.addEventListener("pointerdown", onDown, true);
  doc.addEventListener("keydown", onKey, true);
  open = {
    el,
    close: () => {
      doc.removeEventListener("pointerdown", onDown, true);
      doc.removeEventListener("keydown", onKey, true);
      el.remove();
      open = null;
    },
  };
}
