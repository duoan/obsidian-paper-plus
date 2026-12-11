import { restorePdfjsGlobals } from "./pdfjsGlobalsTaken";

// Imported by pdfjsBundle.ts just after our copy of pdf.js: gives Obsidian's own pdf.js its global names back.
restorePdfjsGlobals();
