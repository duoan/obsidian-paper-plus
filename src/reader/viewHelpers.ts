/** Per-event zoom limits, so one mouse-wheel notch with ctrl/⌘ is a step, not a jump. */
const MIN_FACTOR = 0.8;
const MAX_FACTOR = 1.25;
const LINE_PX = 16;
const PAGE_PX = 800;

/** Scale factor for a ctrl/⌘-wheel event (macOS reports trackpad pinch as ctrl+wheel). */
export function wheelZoomFactor(e: { deltaY: number; deltaMode: number }): number {
  if (!e.deltaY) return 1;
  const px = e.deltaY * (e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? PAGE_PX : 1);
  return Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, Math.exp(-px / 100)));
}

/**
 * Leaves of our view type that hold a placeholder (left over from the plugin being disabled) and
 * must be rebuilt. Deferred leaves — background tabs Obsidian hasn't loaded yet — build themselves.
 */
export function staleLeaves<L extends { view: unknown; isDeferred: boolean }>(leaves: L[], isOurView: (view: unknown) => boolean): L[] {
  return leaves.filter((leaf) => !leaf.isDeferred && !isOurView(leaf.view));
}

/** The reading position saved in a view state by getState(). */
export function pageFromState(state: unknown): number | undefined {
  const page = (state as { page?: unknown } | null)?.page;
  return typeof page === "number" && Number.isInteger(page) && page >= 1 ? page : undefined;
}

const REQUIRED: Array<[string, string[]]> = [
  ["Map.prototype.getOrInsertComputed", ["Map", "prototype", "getOrInsertComputed"]],
  ["Map.prototype.getOrInsert", ["Map", "prototype", "getOrInsert"]],
  ["Promise.withResolvers", ["Promise", "withResolvers"]],
  ["Promise.try", ["Promise", "try"]],
  ["RegExp.escape", ["RegExp", "escape"]],
];

/**
 * Built-ins our pdf.js build calls unconditionally that this JS runtime lacks. builtins.ts fills in all of these
 * where missing, so this only catches a runtime where that failed.
 */
export function missingPdfjsFeatures(g: object): string[] {
  return REQUIRED.filter(([, path]) => {
    let value: unknown = g;
    for (const key of path) value = value == null ? undefined : (value as Record<string, unknown>)[key];
    return typeof value !== "function";
  }).map(([name]) => name);
}

const FIT_SCALES = new Set(["auto", "page-fit", "page-width", "page-actual"]);

/**
 * What a resize means for the viewer. A hidden tab resizes to nothing: re-fitting then would compute a
 * scale from a zero-width pane and scroll a hidden page, so it is skipped.
 */
export function resizeAction(scaleValue: string, width: number, height: number): "skip" | "refit" | "update" {
  if (width <= 0 || height <= 0) return "skip";
  return FIT_SCALES.has(scaleValue) ? "refit" : "update";
}

/**
 * A client point in the frame pdf.js's updateScale anchors zoom on: it subtracts the container's
 * containerTopLeft ([offsetTop, offsetLeft]), not its position on screen.
 */
export function zoomOrigin([x, y]: [number, number], containerRect: { left: number; top: number }, containerTopLeft: number[]): [number, number] {
  const [top = 0, left = 0] = containerTopLeft;
  return [x - containerRect.left + left, y - containerRect.top + top];
}
