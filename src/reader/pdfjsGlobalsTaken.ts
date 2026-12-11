import { PDFJS_GLOBALS, takeGlobals } from "../util/global";

/**
 * Imported by pdfjsBundle.ts just before our copy of pdf.js: takes pdf.js's global names (pdfjsLib, pdfjsViewer,
 * _pdfjsTestingUtils) away from Obsidian's own pdf.js while ours evaluates. pdfjsGlobalsRestored.ts puts them back.
 */
export const restorePdfjsGlobals = takeGlobals(PDFJS_GLOBALS);
