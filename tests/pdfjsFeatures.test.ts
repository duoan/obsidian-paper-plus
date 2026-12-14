import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { missingPdfjsFeatures } from "../src/reader/viewHelpers";

const read = (path: string): string => readFileSync(path, "utf8");

test("Paper+ bundles pdf.js's legacy build: it fills in newer built-ins and syntax that older iPads lack", () => {
  const bundle = read("src/reader/pdfjsBundle.ts");
  expect(bundle).toContain('from "pdfjs-dist/legacy/build/pdf.mjs"');
  expect(bundle).toContain('from "pdfjs-dist/legacy/web/pdf_viewer.mjs"');
  expect(read("src/reader/pdfjs.ts")).toContain('from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw"');
  expect(read("src/styles/index.css")).toContain('@import "pdfjs-dist/legacy/web/pdf_viewer.css"');
});

/**
 * Newer built-ins (Safari 15.4 and later) and how pdf.js calls them. Float16Array is left out: pdf.js checks for it.
 * Method calls are matched by name, so a match may be another object's method of the same name; checking a
 * built-in that wasn't needed costs nothing.
 */
const NEWER: Array<[RegExp, string[]]> = [
  [/\.getOrInsertComputed\(/, ["Map.prototype.getOrInsertComputed", "WeakMap.prototype.getOrInsertComputed"]],
  [/\.getOrInsert\(/, ["Map.prototype.getOrInsert", "WeakMap.prototype.getOrInsert"]],
  [/\bPromise\.withResolvers\b/, ["Promise.withResolvers"]],
  [/\bPromise\.try\b/, ["Promise.try"]],
  [/\bRegExp\.escape\b/, ["RegExp.escape"]],
  [/\bURL\.parse\(/, ["URL.parse"]],
  [/\bAbortSignal\.any\(/, ["AbortSignal.any"]],
  [/\bMath\.sumPrecise\(/, ["Math.sumPrecise"]],
  [/\bUint8Array\.fromBase64\(/, ["Uint8Array.fromBase64"]],
  [/\bUint8Array\.fromHex\(/, ["Uint8Array.fromHex"]],
  [/\.toBase64\(/, ["Uint8Array.prototype.toBase64"]],
  [/\.toHex\(/, ["Uint8Array.prototype.toHex"]],
  [/\.setFromBase64\(/, ["Uint8Array.prototype.setFromBase64"]],
  [/\.setFromHex\(/, ["Uint8Array.prototype.setFromHex"]],
  [/\.transferToFixedLength\(/, ["ArrayBuffer.prototype.transferToFixedLength"]],
  [/\.(?:keys|values|entries)\(\)\.filter\(/, ["Iterator.prototype.filter"]],
  [/\.(?:keys|values|entries)\(\)\.map\(/, ["Iterator.prototype.map"]],
  [/\.(?:keys|values|entries)\(\)\.find\(/, ["Iterator.prototype.find"]],
  [/\.(?:keys|values|entries)\(\)\.some\(/, ["Iterator.prototype.some"]],
  [/\.(?:keys|values|entries)\(\)\.every\(/, ["Iterator.prototype.every"]],
  [/\.(?:keys|values|entries)\(\)\.(?:filter|map)\([^;]*\)\.toArray\(/, ["Iterator.prototype.toArray"]],
  [/\.intersection\(/, ["Set.prototype.intersection"]],
  [/\.union\(/, ["Set.prototype.union"]],
  [/\.difference\(/, ["Set.prototype.difference"]],
  [/\.symmetricDifference\(/, ["Set.prototype.symmetricDifference"]],
  [/\.isSubsetOf\(/, ["Set.prototype.isSubsetOf"]],
  [/\.isSupersetOf\(/, ["Set.prototype.isSupersetOf"]],
  [/\.isDisjointFrom\(/, ["Set.prototype.isDisjointFrom"]],
  [/\.toReversed\(/, ["Array.prototype.toReversed"]],
  [/\.toSorted\(/, ["Array.prototype.toSorted"]],
  [/\.toSpliced\(/, ["Array.prototype.toSpliced"]],
  [/\.findLast\(/, ["Array.prototype.findLast"]],
  [/\bstructuredClone\(/, ["structuredClone"]],
  [/\bArray\.fromAsync\(/, ["Array.fromAsync"]],
  [/\b(?:Object|Map)\.groupBy\(/, ["Object.groupBy", "Map.groupBy"]],
  [/\bIterator\.from\(/, ["Iterator.from"]],
  [/\bError\.isError\(/, ["Error.isError"]],
];

/** pdf.js's own code in a legacy file: what follows the core-js fill-ins (whose feature tests name everything). */
function pdfjsCode(path: string): string {
  const text = read(path);
  const start = text.search(/^;\/\/ \.\/(?:src|web)\//m);
  expect(start, path).toBeGreaterThan(0);
  return text.slice(start);
}

test("every newer built-in the bundled pdf.js calls is checked before the reader opens", () => {
  const checked = new Set(missingPdfjsFeatures({}));
  // The worker is bundled minified (pdf.worker.min.mjs); its readable twin has the same code and the markers.
  for (const file of ["legacy/build/pdf.mjs", "legacy/web/pdf_viewer.mjs", "legacy/build/pdf.worker.mjs"]) {
    const code = pdfjsCode(`node_modules/pdfjs-dist/${file}`);
    for (const [use, names] of NEWER) {
      if (!use.test(code)) continue;
      for (const name of names) expect(checked.has(name), `${file} calls ${name}`).toBe(true);
    }
  }
});

test("the check reports a built-in this runtime lacks, by name, and passes where everything is there", () => {
  const all = missingPdfjsFeatures({});
  expect(all).toContain("WeakMap.prototype.getOrInsertComputed");
  expect(all).toContain("AbortSignal.any");
  const g = { WeakMap: { prototype: {} } };
  expect(missingPdfjsFeatures(g)).toContain("WeakMap.prototype.getOrInsertComputed");
});

test("nothing is checked that the bundled pdf.js doesn't call: a device is never refused for an unused built-in", () => {
  const code = ["legacy/build/pdf.mjs", "legacy/web/pdf_viewer.mjs", "legacy/build/pdf.worker.mjs"].map((f) => pdfjsCode(`node_modules/pdfjs-dist/${f}`));
  const called = new Set(NEWER.filter(([use]) => code.some((c) => use.test(c))).flatMap(([, names]) => names));
  for (const name of missingPdfjsFeatures({})) expect(called.has(name), name).toBe(true);
});
