// Lists a PDF's annotations the way macOS Preview (PDFKit) sees them, and optionally renders a page to PNG.
// Usage: swift scripts/pdfkit-check.swift <file.pdf> [page-number-to-render out.png]
import AppKit
import PDFKit

let args = CommandLine.arguments
guard args.count >= 2, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else {
  print("ERROR cannot open"); exit(1)
}
print("encrypted=\(doc.isEncrypted) locked=\(doc.isLocked) pages=\(doc.pageCount) title=\(doc.documentAttributes?[PDFDocumentAttribute.titleAttribute] ?? "-")")
for i in 0..<doc.pageCount {
  guard let page = doc.page(at: i) else { continue }
  for a in page.annotations {
    let b = a.bounds
    print("p\(i + 1) \(a.type ?? "?") bounds=[\(Int(b.minX)),\(Int(b.minY)),\(Int(b.maxX)),\(Int(b.maxY))] contents=\(a.contents ?? "-")")
  }
}
if args.count >= 4, let n = Int(args[2]), let page = doc.page(at: n - 1) {
  let box = page.bounds(for: .mediaBox)
  let scale: CGFloat = 2
  let size = NSSize(width: box.width * scale, height: box.height * scale)
  let image = NSImage(size: size)
  image.lockFocus()
  if let ctx = NSGraphicsContext.current?.cgContext {
    ctx.setFillColor(NSColor.white.cgColor)
    ctx.fill(CGRect(origin: .zero, size: size))
    ctx.scaleBy(x: scale, y: scale)
    page.draw(with: .mediaBox, to: ctx)  // draws the page and its annotations, as Preview does
  }
  image.unlockFocus()
  if let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) {
    try? png.write(to: URL(fileURLWithPath: args[3]))
    print("rendered page \(n) to \(args[3])")
  }
}
