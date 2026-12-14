/**
 * Our own copy of pdf.js. pdf.mjs assigns `globalThis.pdfjsLib` (and `_pdfjsTestingUtils`), pdf_viewer.mjs reads
 * `pdfjsLib` and assigns `pdfjsViewer`, and Obsidian's built-in viewer uses the same names. ES modules evaluate in
 * the order they are imported, so these four imports take the names away, evaluate pdf.js and its viewer, and give
 * the names back, with nothing else running in between. Keep them in this order. Before all of them, the built-ins
 * pdf.js calls without checking are filled in where this runtime lacks them (builtins.ts).
 */
import "./builtinsInstalled";
import "./pdfjsGlobalsTaken";
import * as lib from "pdfjs-dist";
import * as viewer from "pdfjs-dist/web/pdf_viewer.mjs";
import "./pdfjsGlobalsRestored";

export { lib, viewer };
