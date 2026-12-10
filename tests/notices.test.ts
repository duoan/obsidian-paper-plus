import { expect, test } from "vitest";
import { collectNotices, noticesComment, packageDir, renderNotices } from "../scripts/notices";

test("packageDir: the package an esbuild input belongs to, scoped and nested included", () => {
  expect(packageDir("node_modules/pdfjs-dist/build/pdf.mjs")).toBe("node_modules/pdfjs-dist");
  expect(packageDir("node_modules/@cantoo/pdf-lib/es/api/PDFDocument.js")).toBe("node_modules/@cantoo/pdf-lib");
  expect(packageDir("raw:/Users/x/proj/node_modules/pdfjs-dist/build/pdf.worker.min.mjs")).toBe("/Users/x/proj/node_modules/pdfjs-dist");
  expect(packageDir("node_modules/a/node_modules/b/index.js")).toBe("node_modules/a/node_modules/b");
  expect(packageDir("src/main.ts")).toBeNull();
});

test("collectNotices: each bundled package once, with its license and license text; our own sources ignored", () => {
  const notices = collectNotices([
    "src/main.ts",
    "node_modules/pdfjs-dist/build/pdf.mjs",
    "node_modules/pdfjs-dist/web/pdf_viewer.mjs",
    "node_modules/@cantoo/pdf-lib/es/index.js",
  ]);
  expect(notices.map((n) => n.name)).toEqual(["@cantoo/pdf-lib", "pdfjs-dist"]);
  const pdfjs = notices.find((n) => n.name === "pdfjs-dist");
  expect(pdfjs?.license).toBe("Apache-2.0");
  expect(pdfjs?.text).toContain("Apache License");
  expect(notices.find((n) => n.name === "@cantoo/pdf-lib")?.license).toBe("MIT");
  const md = renderNotices(notices);
  expect(md).toContain("## pdfjs-dist");
  expect(md).toContain("Apache-2.0");
});

test("renderNotices: a package without a license file points to its declared license's text", () => {
  const md = renderNotices([{ name: "monkey-around", version: "3.0.0", license: "ISC", text: "" }]);
  expect(md).toContain("https://spdx.org/licenses/ISC.html");
});

test("noticesComment: the notices as one preserved comment that text inside can't close early", () => {
  const c = noticesComment("Copyright (c) A */ B");
  expect(c.startsWith("/*!\n")).toBe(true);
  expect(c.indexOf("*/")).toBe(c.length - 3);
  expect(c).toContain("Copyright (c) A *\\/ B");
});

test("renderNotices: license texts with Windows line endings come out with LF, so every build writes the same file", () => {
  const md = renderNotices([{ name: "x", version: "1.0.0", license: "MIT", text: "line one\r\nline two\rline three" }]);
  expect(md).not.toContain("\r");
  expect(md).toContain("line one\nline two\nline three");
});
