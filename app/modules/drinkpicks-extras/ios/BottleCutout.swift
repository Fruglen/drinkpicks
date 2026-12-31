import CoreImage
import ImageIO
import UniformTypeIdentifiers
import Vision

/// Lifts the bottle off its background, on the phone. What was behind it never leaves the phone.
enum BottleCutout {
  enum Failure: Error { case unreadable, nothingFound, notSaved }

  /// Writes a see-through PNG of the main thing in the photo, at most `side` pixels tall, with a clear margin.
  @available(iOS 17.0, macOS 14.0, *)
  static func make(from url: URL, side: Int = 1200) throws -> URL {
    // A thumbnail read turns the photo the right way up and leaves its hidden details (place, time) behind.
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: 2400,
    ]
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let photo = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    else { throw Failure.unreadable }

    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: photo)
    try handler.perform([request])
    guard let found = request.results?.first, let main = mainInstance(found) else { throw Failure.nothingFound }
    let buffer = try found.generateMaskedImage(ofInstances: IndexSet(integer: main), from: handler, croppedToInstancesExtent: true)

    let cut = CIImage(cvPixelBuffer: buffer)
    let scale = min(1, CGFloat(side) / max(cut.extent.height, cut.extent.width))
    let sized = cut.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    let margin = max(8, sized.extent.height * 0.04)
    let frame = sized.extent.insetBy(dx: -margin, dy: -margin).integral
    let padded = sized.composited(over: CIImage(color: .clear).cropped(to: frame))
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let image = CIContext().createCGImage(padded, from: frame, format: .RGBA8, colorSpace: space)
    else { throw Failure.notSaved }

    let out = FileManager.default.temporaryDirectory.appendingPathComponent("bottle-\(UUID().uuidString).png")
    guard let file = CGImageDestinationCreateWithURL(out as CFURL, UTType.png.identifier as CFString, 1, nil) else { throw Failure.notSaved }
    CGImageDestinationAddImage(file, image, nil)
    guard CGImageDestinationFinalize(file) else { throw Failure.notSaved }
    return out
  }

  /// The instance in the middle of the photo, else the biggest one.
  @available(iOS 17.0, macOS 14.0, *)
  private static func mainInstance(_ found: VNInstanceMaskObservation) -> Int? {
    let mask = found.instanceMask
    CVPixelBufferLockBaseAddress(mask, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(mask) else { return nil }
    let (w, h, row) = (CVPixelBufferGetWidth(mask), CVPixelBufferGetHeight(mask), CVPixelBufferGetBytesPerRow(mask))
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var all = [Int: Int]()
    var middle = [Int: Int]()
    for y in 0..<h {
      for x in 0..<w {
        let id = Int(bytes[y * row + x])
        if id == 0 { continue }
        all[id, default: 0] += 1
        if x > w * 2 / 5, x < w * 3 / 5 { middle[id, default: 0] += 1 }
      }
    }
    return (middle.max { $0.value < $1.value } ?? all.max { $0.value < $1.value })?.key
  }
}
