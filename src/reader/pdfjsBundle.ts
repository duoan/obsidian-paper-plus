/**
 * Our own copy of pdf.js. pdf.mjs assigns `globalThis.pdfjsLib` (and `_pdfjsTestingUtils`), pdf_viewer.mjs reads
 * `pdfjsLib` and assigns `pdfjsViewer`, and Obsidian's built-in viewer uses the same names. ES modules evaluate in
 * the order they are imported, so these four imports take the names away, evaluate pdf.js and its viewer, and give
 * the names back, with nothing else running in between. Keep them in this order.
 *
 * This is pdf.js's legacy build: it fills in the newer built-ins pdf.js calls (core-js) and rewrites newer syntax,
 * so it runs on older iPads too. The modern build needs a Safari much newer than many iPads have. What the legacy
 * build still leaves to the browser is checked before the reader opens (missingPdfjsFeatures).
 */
import "./pdfjsGlobalsTaken";
import * as lib from "pdfjs-dist/legacy/build/pdf.mjs";
import * as viewer from "pdfjs-dist/legacy/web/pdf_viewer.mjs";
import "./pdfjsGlobalsRestored";

export { lib, viewer };
