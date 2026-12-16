import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { parseCssColor, resolvePagePalette, type PagePalette, type RGB } from "./color";
import { imageRectsFromCoords, remapPixels } from "./remap";

const FALLBACK_BG: RGB = [30, 30, 30];
const FALLBACK_FG: RGB = [220, 220, 220];

interface RenderedPageView {
  canvas?: HTMLCanvasElement | null;
  imageCoordinates?: ArrayLike<number> | null;
}

export interface DarkRenderer {
  /** Re-read theme colours and the setting, then re-render every page. */
  refresh(): void;
  /** Whether pages are currently recoloured (dark, sepia or green), not shown as printed. */
  isActive(): boolean;
  /** Names the current recolouring, so a cached rendering can tell whether it still matches; "" when there is none. */
  key(): string;
  /** Recolour a page rendered onto `canvas` (raster images, given as pdf.js image coordinates, keep their colours). */
  recolor(canvas: HTMLCanvasElement, imageCoordinates: ArrayLike<number> | null | undefined): void;
}

/** Recolours each page canvas after pdf.js renders it (dark pages, sepia or green paper), leaving raster images untouched. */
export function attachDarkRenderer(view: PaperView, plugin: PaperPlusPlugin): DarkRenderer {
  let colors = readThemeColors();

  const palette = (): PagePalette | null =>
    resolvePagePalette(
      plugin.settings.pageColor,
      activeDocument.body.hasClass("theme-dark"),
      !!view.file && plugin.settings.originalColorPaths.includes(view.file.path),
      colors,
    );
  const isActive = (): boolean => palette() !== null;
  const key = (): string => {
    const p = palette();
    return p ? `${p.mode}:${p.bg.join(",")}:${p.fg.join(",")}` : "";
  };

  const recolor = (canvas: HTMLCanvasElement, imageCoordinates: ArrayLike<number> | null | undefined): void => {
    const p = palette();
    const ctx = canvas.getContext("2d");
    if (!p || !ctx || canvas.width === 0 || canvas.height === 0) return;
    const { width, height } = canvas;
    const image = ctx.getImageData(0, 0, width, height);
    remapPixels(image.data, width, height, p, imageRectsFromCoords(imageCoordinates ?? [], width, height));
    ctx.putImageData(image, 0, 0);
    canvas.addClass("pp-remapped");
  };

  const onRendered = ({ pageNumber, error }: { pageNumber: number; error?: unknown }): void => {
    if (error || !isActive()) return;
    const pageView = view.pdfViewer.getPageView(pageNumber - 1) as RenderedPageView | undefined;
    if (pageView?.canvas) recolor(pageView.canvas, pageView.imageCoordinates);
  };
  view.eventBus.on("pagerendered", onRendered);

  /** The page background while a page renders, and the classes that switch highlight blending for dark pages. */
  const showPalette = (): void => {
    const p = palette();
    view.container.toggleClass("pp-recolored", !!p);
    view.container.toggleClass("pp-dark", p?.mode === "invert");
    // On the view, so the link preview (beside the page container) gets it too.
    view.contentEl.setCssProps({ "--pp-page-bg": p ? `rgb(${p.bg.join(", ")})` : "" });
  };

  const refresh = (): void => {
    colors = readThemeColors();
    showPalette();
    view.toolbar.updateDarkButton();
    view.pdfViewer.refresh();
  };
  // The theme listener (css-change → refresh) is registered by PaperView.onload, so a view that
  // is constructed but never loaded can't leave a listener behind.
  showPalette();

  return { refresh, isActive, key, recolor };
}

function readThemeColors(): { bg: RGB; fg: RGB } {
  const style = getComputedStyle(activeDocument.body);
  return {
    bg: toRGB(style.getPropertyValue("--background-primary")) ?? FALLBACK_BG,
    fg: toRGB(style.getPropertyValue("--text-normal")) ?? FALLBACK_FG,
  };
}

/** Any CSS colour the browser understands (hsl(), names, color-mix()…) → RGB, via canvas normalisation. */
function toRGB(value: string): RGB | null {
  const direct = parseCssColor(value);
  if (direct || !value.trim()) return direct;
  const ctx = createEl("canvas").getContext("2d");
  if (!ctx) return null;
  const sentinel = "#010203";
  ctx.fillStyle = sentinel;
  ctx.fillStyle = value.trim();
  const normalised = String(ctx.fillStyle);
  return normalised === sentinel ? null : parseCssColor(normalised);
}
