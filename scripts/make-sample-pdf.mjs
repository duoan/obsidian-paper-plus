// Writes a small synthetic "paper" PDF for manual and CLI checks, with no network access:
// 6 pages, an outline, a raster image and a filled vector box (dark-mode checks),
// citation links to named destinations `cite.*` (citation checks), one internal
// section link, one external URI link, and a References page.
// Usage: node scripts/make-sample-pdf.mjs <output.pdf>
import { writeFileSync } from "node:fs";

const out = process.argv[2];
if (!out) throw new Error("usage: node scripts/make-sample-pdf.mjs <output.pdf>");

const objects = []; // index i holds object number i+1 (Buffer)
const reserve = () => objects.push(null);
const set = (num, body) => (objects[num - 1] = Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1"));
const esc = (s) => s.replace(/[\\()]/g, (c) => "\\" + c);

const CATALOG = 1, PAGES = 2, DESTS = 3, OUTLINES = 4, F1 = 5, F2 = 6, IMG = 7;
for (let i = 0; i < 7; i++) reserve();
const NPAGES = 6;
const pageNums = [], contentNums = [];
for (let i = 0; i < NPAGES; i++) {
  reserve(); pageNums.push(objects.length);
  reserve(); contentNums.push(objects.length);
}

const text = (font, size, x, y, s) => `BT /${font} ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET\n`;
const filler = (y0, n) => {
  let s = "";
  for (let i = 0; i < n; i++) {
    s += text("F1", 11, 72, y0 - i * 15, "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.");
  }
  return s;
};

const annots = []; // [pageIndex, objNum]
const link = (pageIndex, rect, entry) => {
  reserve();
  const num = objects.length;
  set(num, `<< /Type /Annot /Subtype /Link /Rect [${rect.join(" ")}] /Border [0 0 0] ${entry} >>`);
  annots.push([pageIndex, num]);
};

// Page 1: title, abstract, citations.
let p1 = text("F2", 18, 72, 740, "A Synthetic Paper for Paper Plus");
p1 += text("F1", 11, 72, 715, "Anonymous Authors");
p1 += text("F2", 13, 72, 680, "1 Introduction");
p1 += text("F1", 11, 72, 655, "Transformers replaced recurrence with attention");
p1 += text("F1", 11, 318, 655, "[1]");
p1 += text("F1", 11, 72, 640, "and sparse mixtures of experts scale them further");
p1 += text("F1", 11, 330, 640, "[2]");
p1 += text("F1", 11, 72, 625, "while in-context learning emerges at scale");
p1 += text("F1", 11, 290, 625, "[3].");
p1 += text("F1", 11, 72, 600, "See Section 3 for the method and the project page for code.");
p1 += filler(575, 10);
link(0, [316, 652, 334, 666], "/Dest (cite.vaswani2017)");
link(0, [328, 637, 346, 651], "/Dest (cite.jiang2024)");
link(0, [288, 622, 306, 636], "/Dest (cite.brown2020)");
link(0, [94, 597, 145, 611], `/Dest [${pageNums[2]} 0 R /XYZ 72 740 null]`);
link(0, [248, 597, 314, 611], "/A << /S /URI /URI (https://example.org/project) >>");

// Page 2: a raster image and a vector box.
let p2 = text("F2", 13, 72, 740, "2 Figures");
p2 += "q 240 0 0 160 72 520 cm /Im1 Do Q\n";
p2 += "q 0.85 0.2 0.2 rg 340 520 160 160 re f Q\n";
p2 += text("F1", 11, 72, 500, "Figure 1: a raster image (left) and a filled vector box (right).");
p2 += filler(470, 12);

const pagesContent = [p1, p2];
for (let i = 2; i < NPAGES - 1; i++) {
  pagesContent.push(text("F2", 13, 72, 740, `${i + 1} Section ${i + 1}`) + filler(715, 30));
}

// Last page: references.
let refs = text("F2", 13, 72, 740, "References");
const entries = [
  ["[1] Ashish Vaswani, Noam Shazeer, Niki Parmar, et al. Attention is all you need.", "In Advances in Neural Information Processing Systems, 2017. arXiv:1706.03762."],
  ["[2] Albert Q. Jiang, Alexandre Sablayrolles, et al. Mixtral of experts.", "arXiv preprint arXiv:2401.04088, 2024."],
  ["[3] Tom Brown, Benjamin Mann, Nick Ryder, et al. Language models are few-shot learners.", "In Advances in Neural Information Processing Systems, 2020."],
];
const refY = [710, 670, 630];
entries.forEach(([a, b], i) => {
  refs += text("F1", 10, 72, refY[i], a);
  refs += text("F1", 10, 90, refY[i] - 13, b);
});
pagesContent.push(refs);

const lastPage = pageNums[NPAGES - 1];
set(DESTS, `<< /Names [(cite.brown2020) [${lastPage} 0 R /XYZ 72 ${refY[2] + 12} null] (cite.jiang2024) [${lastPage} 0 R /XYZ 72 ${refY[1] + 12} null] (cite.vaswani2017) [${lastPage} 0 R /XYZ 72 ${refY[0] + 12} null]] >>`);
set(CATALOG, `<< /Type /Catalog /Pages ${PAGES} 0 R /Names << /Dests ${DESTS} 0 R >> /Outlines ${OUTLINES} 0 R /PageMode /UseOutlines >>`);
set(F1, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
set(F2, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

// 4x4 RGB image: a colour ramp, so inverted colours would be obvious.
const px = [];
for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) px.push(60 * x + 40, 50 * y + 40, 200 - 40 * x);
const imgData = Buffer.from(px);
set(IMG, Buffer.concat([
  Buffer.from(`<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate false /Length ${imgData.length} >>\nstream\n`, "latin1"),
  imgData,
  Buffer.from("\nendstream", "latin1"),
]));

// Outline: one entry per page heading.
const outlineNums = [];
const titles = ["1 Introduction", "2 Figures", "3 Section 3", "4 Section 4", "5 Section 5", "References"];
for (let i = 0; i < titles.length; i++) { reserve(); outlineNums.push(objects.length); }
titles.forEach((t, i) => {
  const prev = i > 0 ? `/Prev ${outlineNums[i - 1]} 0 R ` : "";
  const next = i < titles.length - 1 ? `/Next ${outlineNums[i + 1]} 0 R ` : "";
  set(outlineNums[i], `<< /Title (${esc(t)}) /Parent ${OUTLINES} 0 R ${prev}${next}/Dest [${pageNums[i]} 0 R /XYZ 0 792 null] >>`);
});
set(OUTLINES, `<< /Type /Outlines /First ${outlineNums[0]} 0 R /Last ${outlineNums.at(-1)} 0 R /Count ${titles.length} >>`);

set(PAGES, `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${NPAGES} >>`);
pageNums.forEach((num, i) => {
  const content = pagesContent[i];
  set(contentNums[i], `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}endstream`);
  const pageAnnots = annots.filter(([p]) => p === i).map(([, n]) => `${n} 0 R`);
  const annotEntry = pageAnnots.length ? ` /Annots [${pageAnnots.join(" ")}]` : "";
  set(num, `<< /Type /Page /Parent ${PAGES} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${F1} 0 R /F2 ${F2} 0 R >> /XObject << /Im1 ${IMG} 0 R >> >> /Contents ${contentNums[i]} 0 R${annotEntry} >>`);
});

const parts = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
let offset = parts[0].length;
const offsets = [];
objects.forEach((body, i) => {
  if (!body) throw new Error(`object ${i + 1} was reserved but never set`);
  offsets.push(offset);
  const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1")]);
  parts.push(chunk);
  offset += chunk.length;
});
let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (const o of offsets) xref += `${String(o).padStart(10, "0")} 00000 n \n`;
xref += `trailer\n<< /Size ${objects.length + 1} /Root ${CATALOG} 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
parts.push(Buffer.from(xref, "latin1"));
writeFileSync(out, Buffer.concat(parts));
console.log(`wrote ${out} (${NPAGES} pages)`);
