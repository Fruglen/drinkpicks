// Cuts each brand bottle out of its studio photo (the Drinkpicks website's bottle photos, in
// design-kit/images/brand-bottles) with Apple's subject masking, trims it to the bottle and saves it
// as a see-through PNG 640 pixels tall. make.sh turns those into the app's WebP files.
// Run on a Mac: swiftc -O cutout.swift -o /tmp/cutout && /tmp/cutout <photos folder> <out folder>
import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation
import Vision

// Photos with something else beside the bottle: keep only this column range (source pixels).
let keepColumns: [String: ClosedRange<Int>] = [
  "b-glenfiddich": 380...534, // the gift tube stands to the left
]

// Pictures that arrive already cut out (see-through background) where the subject masking picks only
// part of the label art, or eats into a white can or leaves a hole in a dark bottle: keep the picture's own outline.
let ownOutline: Set<String> = ["b-voodooranger", "b-josh-cabernet", "b-topochico"]

let args = CommandLine.arguments
let inDir = URL(fileURLWithPath: args[1]), outDir = URL(fileURLWithPath: args[2])
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
let ctx = CIContext()
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!

for file in try FileManager.default.contentsOfDirectory(atPath: inDir.path).sorted() where file.hasSuffix(".webp") || file.hasSuffix(".png") {
  let name = (file as NSString).deletingPathExtension
  guard let src = CIImage(contentsOf: inDir.appendingPathComponent(file)) else { print(name, "unreadable"); continue }
  var cut = src
  if !ownOutline.contains(name) {
    let req = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(ciImage: src)
    try handler.perform([req])
    guard let result = req.results?.first else { print(name, "no bottle found"); continue }
    // The mask, pulled in a little so no background light fringes the bottle's edge.
    let maskBuf = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
    let erode = CIFilter.morphologyMinimum()
    erode.inputImage = CIImage(cvPixelBuffer: maskBuf)
    erode.radius = 1.5
    let blend = CIFilter.blendWithMask()
    blend.inputImage = src
    blend.backgroundImage = CIImage(color: .clear).cropped(to: src.extent)
    blend.maskImage = erode.outputImage!.cropped(to: src.extent)
    cut = blend.outputImage!.cropped(to: src.extent)
  }
  let W = Int(cut.extent.width), H = Int(cut.extent.height)
  // Read the pixels to find the bottle's box (alpha over half).
  guard let cg = ctx.createCGImage(cut, from: cut.extent) else { continue }
  var px = [UInt8](repeating: 0, count: W * H * 4)
  let bm = CGContext(data: &px, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4, space: srgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  bm.draw(cg, in: CGRect(x: 0, y: 0, width: W, height: H))
  let cols = keepColumns[name] ?? 0...(W - 1)
  var x0 = W, x1 = -1, y0 = H, y1 = -1
  for y in 0..<H { for x in cols where px[(y * W + x) * 4 + 3] > 127 { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } }
  guard x1 > x0, y1 > y0 else { print(name, "empty"); continue }
  // The bitmap's rows run from the top; Core Image counts y from the bottom.
  let box = CGRect(x: x0, y: H - 1 - y1, width: x1 - x0 + 1, height: y1 - y0 + 1)
  cut = cut.cropped(to: box).transformed(by: CGAffineTransform(translationX: -box.minX, y: -box.minY))
  let scale = 640.0 / box.height
  cut = cut.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
  let out = outDir.appendingPathComponent(String(name.dropFirst(2)) + ".png")
  try ctx.writePNGRepresentation(of: cut, to: out, format: .RGBA8, colorSpace: srgb)
  print(name, "ok", Int(box.width * scale), "x 640")
}
