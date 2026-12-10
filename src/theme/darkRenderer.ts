import type PaperPlusPlugin from "../main";
import type { PaperView } from "../reader/PaperView";
import { parseCssColor, resolveDarkMode, type RGB } from "./color";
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
  /** Whether pages are currently shown in theme colours. */
  isActive(): boolean;
  /** Recolour a page rendered onto `canvas` (raster images, given as pdf.js image coordinates, keep their colours). */
  recolor(canvas: HTMLCanvasElement, imageCoordinates: ArrayLike<number> | null | undefined): void;
}

/** Recolours each page canvas after pdf.js renders it, leaving raster images untouched. */
export function attachDarkRenderer(view: PaperView, plugin: PaperPlusPlugin): DarkRenderer {
  let colors = readThemeColors();

  const isActive = (): boolean =>
    resolveDarkMode(
      plugin.settings.darkMode,
      activeDocument.body.hasClass("theme-dark"),
      !!view.file && plugin.settings.originalColorPaths.includes(view.file.path),
    );

  const recolor = (canvas: HTMLCanvasElement, imageCoordinates: ArrayLike<number> | null | undefined): void => {
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width === 0 || canvas.height === 0) return;
    const { width, height } = canvas;
    const image = ctx.getImageData(0, 0, width, height);
    remapPixels(image.data, width, height, colors.bg, colors.fg, imageRectsFromCoords(imageCoordinates ?? [], width, height));
    ctx.putImageData(image, 0, 0);
    canvas.addClass("pp-remapped");
  };

  const onRendered = ({ pageNumber, error }: { pageNumber: number; error?: unknown }): void => {
    if (error || !isActive()) return;
    const pageView = view.pdfViewer.getPageView(pageNumber - 1) as RenderedPageView | undefined;
    if (pageView?.canvas) recolor(pageView.canvas, pageView.imageCoordinates);
  };
  view.eventBus.on("pagerendered", onRendered);

  const refresh = (): void => {
    colors = readThemeColors();
    view.container.toggleClass("pp-dark", isActive());
    view.toolbar.updateDarkButton();
    view.pdfViewer.refresh();
  };
  // The theme listener (css-change → refresh) is registered by PaperView.onload, so a view that
  // is constructed but never loaded can't leave a listener behind.
  view.container.toggleClass("pp-dark", isActive());

  return { refresh, isActive, recolor };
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
