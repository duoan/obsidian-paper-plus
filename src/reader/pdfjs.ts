import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw";
import { lib, viewer } from "./pdfjsBundle";

export interface PdfjsBundle {
  lib: typeof import("pdfjs-dist");
  viewer: typeof import("pdfjs-dist/web/pdf_viewer.mjs");
}

let bundle: PdfjsBundle | null = null;

/** Our copy of pdf.js (evaluated when the plugin loads, see pdfjsBundle.ts); its worker starts on first use. */
export function getPdfjs(): PdfjsBundle {
  if (bundle) return bundle;
  bundle = { lib, viewer };
  setUpWorker(lib);
  return bundle;
}

function setUpWorker(lib: PdfjsBundle["lib"]): void {
  // The legacy worker fills in the built-ins it needs in its own global, as the page's pdf.js does.
  const url = URL.createObjectURL(new Blob([workerSrc], { type: "text/javascript" }));
  // workerSrc doubles as the source pdf.js imports for its main-thread fallback.
  lib.GlobalWorkerOptions.workerSrc = url;
  // rendererSrc is deliberately left unset: pages must render on main-thread canvases
  // so the dark-mode pass can read their pixels.
  try {
    lib.GlobalWorkerOptions.workerPort = new Worker(url, { type: "module" });
  } catch (e) {
    console.warn("Paper+: PDF worker unavailable, parsing on the main thread", e);
  }
}
