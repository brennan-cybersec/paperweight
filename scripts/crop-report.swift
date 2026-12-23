// Step 7: run the app's own crop and glare code (app/modules/card-crop/ios/CardImaging.swift)
// on photos on the Mac, and write the results to a folder to look at.
//
// Crop every test photo (fronts and backs), say raw or slab, and measure glare:
//   swiftc -O -o /tmp/crop-report scripts/crop-report.swift app/modules/card-crop/ios/CardImaging.swift
//   /tmp/crop-report crop test-cards <output folder>
// Merge two photos of the same card (the second taken at a slight tilt):
//   /tmp/crop-report merge first.jpg second.jpg <output folder>
// Output JPEGs carry no location data: only pixels are written.
import CoreImage
import Foundation

@main
struct CropReport {
  static func main() throws {
    let args = CommandLine.arguments
    let imaging = CardImaging()

    func cropped(_ url: URL) throws -> (CIImage, FoundCard) {
      let image = try imaging.load(url)
      let found = try imaging.find(in: image)
      return (imaging.straighten(image, found.corners ?? imaging.centeredCorners(for: image)), found)
    }
    func save(_ image: CIImage, _ url: URL) throws {
      try imaging.jpeg(image, longSide: 1200, quality: 0.82).data.write(to: url)
    }

    if args.count == 4, args[1] == "crop" {
      let inDir = URL(fileURLWithPath: args[2]), outDir = URL(fileURLWithPath: args[3])
      try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
      let files = try FileManager.default.contentsOfDirectory(atPath: inDir.path)
        .filter { $0.range(of: #"^card\d\d(_back)?\.jpg$"#, options: .regularExpression) != nil }.sorted()
      var missed: [String] = [], glare: [String] = [], slabs: [String] = []
      for name in files {
        let (card, found) = try cropped(inDir.appendingPathComponent(name))
        let g = imaging.checkGlare(card)
        try save(card, outDir.appendingPathComponent(name))
        if g.fraction > 0 { try save(imaging.glarePicture(card), outDir.appendingPathComponent("glare-" + name)) }
        let shape = card.extent.width / card.extent.height
        print(String(format: "%@  %@  shape %.2f  glare %.2f%%  (%@)", name,
                     found.corners == nil ? "MISSED" : found.kind.rawValue, shape, g.fraction * 100, found.detail))
        if found.corners == nil { missed.append(name) }
        if found.kind == .slab { slabs.append(name) }
        if g.hasGlare { glare.append(name) }
      }
      print("\n\(files.count) photos: \(files.count - missed.count) found, missed \(missed.isEmpty ? "none" : missed.joined(separator: ", "))")
      print("slab: \(slabs.isEmpty ? "none" : slabs.joined(separator: ", "))")
      print("glare (asks for a second photo): \(glare.isEmpty ? "none" : glare.joined(separator: ", "))")
    } else if args.count == 5, args[1] == "merge" {
      let outDir = URL(fileURLWithPath: args[4])
      try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
      let (a, fa) = try cropped(URL(fileURLWithPath: args[2]))
      let (b, fb) = try cropped(URL(fileURLWithPath: args[3]))
      let merged = try imaging.merge(a, b)
      try save(a, outDir.appendingPathComponent("1-first.jpg"))
      try save(b, outDir.appendingPathComponent("2-second.jpg"))
      try save(merged.card, outDir.appendingPathComponent("3-merged.jpg"))
      print("first: \(fa.kind.rawValue), glare \(String(format: "%.2f%%", imaging.checkGlare(a).fraction * 100))")
      print("second: \(fb.kind.rawValue), glare \(String(format: "%.2f%%", imaging.checkGlare(b).fraction * 100))")
      print(String(format: "filled %.2f%% of the card from the second photo; glare in both (kept) %.2f%%; %@",
                   merged.filled * 100, merged.leftover * 100, merged.aligned))
      print(String(format: "around the glare %.3f, lined up: %@", merged.ringDiff, merged.linedUp ? "yes" : "no"))
      print("merged: glare \(String(format: "%.2f%%", imaging.checkGlare(merged.card).fraction * 100))")
    } else if args.count == 4, args[1] == "selftest" {
      // fake glare on a real card: the second photo is shifted, slightly turned, 10% darker,
      // with its glare somewhere else. The merge should give back the card without glare.
      let outDir = URL(fileURLWithPath: args[3])
      try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
      let (card0, _) = try cropped(URL(fileURLWithPath: args[2]))
      let scale = 1200 / max(card0.extent.width, card0.extent.height)
      let card = card0.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
      let w = card.extent.width, h = card.extent.height
      func glare(_ img: CIImage, at p: CGPoint, r: CGFloat) -> CIImage {
        let spot = CIFilter(name: "CIRadialGradient", parameters: [
          "inputCenter": CIVector(x: p.x * w, y: p.y * h), "inputRadius0": r * 0.55, "inputRadius1": r,
          "inputColor0": CIColor(red: 1, green: 1, blue: 1, alpha: 1), "inputColor1": CIColor(red: 1, green: 1, blue: 1, alpha: 0),
        ])!.outputImage!.cropped(to: img.extent)
        return spot.composited(over: img)
      }
      let first = glare(card, at: CGPoint(x: 0.35, y: 0.55), r: w * 0.12)
      let shifted = card
        .transformed(by: CGAffineTransform(translationX: -w / 2, y: -h / 2).rotated(by: 0.012).translatedBy(x: w / 2 + 9, y: h / 2 - 6))
        .applyingFilter("CIColorMatrix", parameters: [
          "inputRVector": CIVector(x: 0.9, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: 0.9, z: 0, w: 0),
          "inputBVector": CIVector(x: 0, y: 0, z: 0.9, w: 0)])
        .clampedToExtent().cropped(to: card.extent)
      let second = glare(shifted, at: CGPoint(x: 0.7, y: 0.3), r: w * 0.12)
      let merged = try imaging.merge(first, second)
      try save(first, outDir.appendingPathComponent("1-first.jpg"))
      try save(second, outDir.appendingPathComponent("2-second.jpg"))
      try save(merged.card, outDir.appendingPathComponent("3-merged.jpg"))
      try save(card, outDir.appendingPathComponent("0-original.jpg"))
      // how far the merged card is from the original, inside the first photo's glare spot and overall
      func diff(_ a: CIImage, _ b: CIImage, _ box: CGRect) -> Double {
        let d = a.applyingFilter("CIDifferenceBlendMode", parameters: [kCIInputBackgroundImageKey: b]).cropped(to: box)
        let v = imaging.average(d.transformed(by: CGAffineTransform(translationX: -box.minX, y: -box.minY)))
        return (v[0] + v[1] + v[2]) / 3 * 255
      }
      let spot = CGRect(x: 0.35 * w - w * 0.06, y: 0.55 * h - w * 0.06, width: w * 0.12, height: w * 0.12)
      print(String(format: "glare: first %.2f%%, second %.2f%%, merged %.2f%%",
        imaging.checkGlare(first).fraction * 100, imaging.checkGlare(second).fraction * 100, imaging.checkGlare(merged.card).fraction * 100))
      print(String(format: "filled %.2f%%, left %.2f%%, %@", merged.filled * 100, merged.leftover * 100, merged.aligned))
      print(String(format: "around the glare %.3f, lined up: %@", merged.ringDiff, merged.linedUp ? "yes" : "no"))
      print(String(format: "difference from the original, 0-255: in the glare spot before %.1f, after %.1f; whole card after %.1f",
        diff(first, card, spot), diff(merged.card, card, spot), diff(merged.card, card, card.extent)))
    } else {
      print("usage: crop-report crop <test-cards dir> <out dir> | crop-report merge <first> <second> <out dir>")
      exit(1)
    }
  }
}
