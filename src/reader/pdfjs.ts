import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?raw";
import { PDFJS_GLOBALS, withGlobalRestored } from "../util/global";

export interface PdfjsBundle {
  lib: typeof import("pdfjs-dist");
  viewer: typeof import("pdfjs-dist/web/pdf_viewer.mjs");
}

let bundle: PdfjsBundle | null = null;

/**
 * Lazily evaluate our own copy of pdf.js. pdf.mjs assigns `globalThis.pdfjsLib` (and
 * `_pdfjsTestingUtils`), pdf_viewer.mjs reads `pdfjsLib` and assigns `pdfjsViewer`, and
 * Obsidian's built-in viewer uses the same names. So both are required — not imported, which
 * would be hoisted — inside withGlobalRestored, in this order.
 */
export function getPdfjs(): PdfjsBundle {
  if (bundle) return bundle;
  bundle = withGlobalRestored(PDFJS_GLOBALS, () => {
    const lib = require("pdfjs-dist") as PdfjsBundle["lib"];
    const viewer = require("pdfjs-dist/web/pdf_viewer.mjs") as PdfjsBundle["viewer"];
    return { lib, viewer };
  });
  setUpWorker(bundle.lib);
  return bundle;
}

function setUpWorker(lib: PdfjsBundle["lib"]): void {
  const url = URL.createObjectURL(new Blob([workerSrc], { type: "text/javascript" }));
  // workerSrc doubles as the source pdf.js imports for its main-thread fallback.
  lib.GlobalWorkerOptions.workerSrc = url;
  // rendererSrc is deliberately left unset: pages must render on main-thread canvases
  // so the dark-mode pass can read their pixels.
  try {
    lib.GlobalWorkerOptions.workerPort = new Worker(url, { type: "module" });
  } catch (e) {
    console.warn("Paper Plus: PDF worker unavailable, parsing on the main thread", e);
  }
}
