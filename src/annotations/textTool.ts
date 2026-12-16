import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { isTextTool, toolColor } from "../reader/tools";
import type { Annotation } from "./model";
import { currentRange } from "./selection";

type TextKind = "highlight" | "underline";

interface Boundary {
  node: Node;
  offset: number;
}

/** The text position under a point, if it's text in one of this reader's text layers. */
function boundaryAt(doc: Document, container: HTMLElement, x: number, y: number): Boundary | null {
  const range = doc.caretRangeFromPoint?.(x, y);
  const node = range?.startContainer;
  if (!range || !node || node.nodeType !== Node.TEXT_NODE || !container.contains(node)) return null;
  if (!node.parentElement?.closest(".textLayer")) return null;
  return { node, offset: range.startOffset };
}

/** Select from one text position to another, whichever comes first in the document. */
function select(doc: Document, a: Boundary, b: Boundary): void {
  const range = doc.createRange();
  const after = a.node === b.node ? b.offset < a.offset : (a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
  const [start, end] = after ? [b, a] : [a, b];
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const sel = doc.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/**
 * Highlight and Underline as tools, as in Zotero: what a mouse or Pencil drags over is marked at once, in the tool's
 * color. A mouse drag makes the browser's own selection, marked on release. WebKit doesn't select text with a Pencil
 * drag, so the Pencil's drag is turned into a selection here, from the text under where it went down to the text under
 * it now. A finger scrolls; its long press still selects, and gets the selection bar.
 */
export class TextTool {
  private pen: { pointerId: number; start: Boundary } | null = null;

  constructor(
    private readonly view: PaperView,
    private readonly plugin: PaperPlusPlugin,
    private readonly create: (kind: TextKind, color: string) => Annotation[],
  ) {
    const c = view.container;
    // Capture phase: before pdf.js's links and the annotation click handler.
    view.registerDomEvent(c, "pointerdown", (e) => this.down(e), { capture: true });
    view.registerDomEvent(c, "pointermove", (e) => this.move(e), { capture: true });
    view.registerDomEvent(c, "pointerup", (e) => this.up(e), { capture: true });
    view.registerDomEvent(c, "pointercancel", (e) => this.end(e.pointerId), { capture: true });
    view.register(view.tools.onChange(() => (this.pen = null)));
  }

  private tool(): TextKind | null {
    const tool = this.view.tools.active;
    return isTextTool(tool) ? tool : null;
  }

  private down(e: PointerEvent): void {
    if (!this.tool() || e.pointerType !== "pen" || e.button !== 0 || this.pen) return;
    const start = boundaryAt(this.view.container.doc, this.view.container, e.clientX, e.clientY);
    if (!start) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      this.view.container.setPointerCapture(e.pointerId);
    } catch {
      // Already released; the drag still works without capture.
    }
    this.pen = { pointerId: e.pointerId, start };
  }

  private move(e: PointerEvent): void {
    const pen = this.pen;
    if (pen?.pointerId !== e.pointerId) return;
    e.preventDefault();
    const doc = this.view.container.doc;
    const end = boundaryAt(doc, this.view.container, e.clientX, e.clientY);
    if (end) select(doc, pen.start, end);
  }

  private up(e: PointerEvent): void {
    if (this.pen?.pointerId === e.pointerId) {
      e.preventDefault();
      this.end(e.pointerId);
      this.mark();
      return;
    }
    // The browser settles a mouse selection after pointerup.
    if (this.tool() && e.pointerType === "mouse" && e.button === 0) window.setTimeout(() => this.mark(), 0);
  }

  private end(pointerId: number): void {
    if (this.pen?.pointerId !== pointerId) return;
    this.pen = null;
    if (this.view.container.hasPointerCapture(pointerId)) this.view.container.releasePointerCapture(pointerId);
  }

  /** Mark the current selection with the active text tool, if there's one and the selection is in this reader. */
  private mark(): void {
    const tool = this.tool();
    const color = tool ? toolColor(this.plugin.settings, tool) : null;
    if (tool && color && currentRange(this.view)) this.create(tool, color);
  }
}
