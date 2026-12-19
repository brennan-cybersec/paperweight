// Finds a trading card in a photo and straightens it. The method matches
// scripts/crop-card-art.swift: Apple's document finder and rectangle finder each suggest
// rectangles; keep card-shaped ones near the middle, and of the big ones take the one
// closest to a card's exact shape (2.5 x 3.5 in), so a toploader loses to the card inside it.
// No card found: a centered crop at card shape. Output JPEGs carry no location data.
import CoreImage
import ExpoModulesCore
import Foundation
import Vision

public class CardCropModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CardCrop")

    AsyncFunction("cropCard") { (uri: String) -> [String: Any] in
      try CardCropper().crop(uri: uri)
    }
  }
}

struct CardCropError: Error, CustomStringConvertible {
  let description: String
}

final class CardCropper {
  private let ctx = CIContext()
  private let cardShape: CGFloat = 2.5 / 3.5

  func crop(uri: String) throws -> [String: Any] {
    guard let url = URL(string: uri), url.isFileURL || uri.hasPrefix("/") else {
      throw CardCropError(description: "Not a file: \(uri)")
    }
    let fileURL = url.isFileURL ? url : URL(fileURLWithPath: uri)
    // apply the photo's rotation so the card is upright
    guard let image = CIImage(contentsOf: fileURL, options: [.applyOrientationProperty: true]) else {
      throw CardCropError(description: "Can't read the photo.")
    }

    let (rect, detail) = try findCard(in: image)
    let card: CIImage
    if let r = rect {
      let w = image.extent.width, h = image.extent.height
      func pt(_ p: CGPoint) -> CIVector { CIVector(x: p.x * w, y: p.y * h) }
      let straight = image.applyingFilter("CIPerspectiveCorrection", parameters: [
        "inputTopLeft": pt(r.topLeft), "inputTopRight": pt(r.topRight),
        "inputBottomLeft": pt(r.bottomLeft), "inputBottomRight": pt(r.bottomRight),
      ])
      card = straight.transformed(by: CGAffineTransform(translationX: -straight.extent.minX, y: -straight.extent.minY))
    } else {
      // centered crop at card shape, 70% of the photo's width
      let cw = image.extent.width * 0.7
      let ch = min(cw / cardShape, image.extent.height)
      let box = CGRect(x: image.extent.midX - cw / 2, y: image.extent.midY - ch / 2, width: cw, height: ch)
      card = image.cropped(to: box).transformed(by: CGAffineTransform(translationX: -box.minX, y: -box.minY))
    }

    let read = try jpeg(card, longSide: 1568, quality: 0.85)
    let art = try jpeg(card, longSide: 600, quality: 0.8)
    let artURL = FileManager.default.temporaryDirectory
      .appendingPathComponent("card-\(UUID().uuidString).jpg")
    try art.data.write(to: artURL)

    return [
      "found": rect != nil,
      "readBase64": read.data.base64EncodedString(),
      "artUri": artURL.absoluteString,
      "artBase64": art.data.base64EncodedString(),
      "width": Int(art.size.width),
      "height": Int(art.size.height),
      "detail": detail,
    ]
  }

  // returns the card's corners (or nil) and a short note of what Vision found, for the dev log
  private func findCard(in image: CIImage) throws -> (VNRectangleObservation?, String) {
    let rects = VNDetectRectanglesRequest()
    rects.minimumAspectRatio = 0.5
    rects.maximumAspectRatio = 0.9
    rects.minimumSize = 0.2
    rects.minimumConfidence = 0.3
    rects.quadratureTolerance = 30
    rects.maximumObservations = 5
    let doc = VNDetectDocumentSegmentationRequest()
    try VNImageRequestHandler(ciImage: image).perform([doc, rects])
    let candidates = (doc.results ?? []) + (rects.results ?? [])

    let pw = image.extent.width, ph = image.extent.height
    func dist(_ a: CGPoint, _ b: CGPoint) -> CGFloat { hypot((a.x - b.x) * pw, (a.y - b.y) * ph) }
    func shape(_ r: VNRectangleObservation) -> CGFloat {
      let wide = (dist(r.topLeft, r.topRight) + dist(r.bottomLeft, r.bottomRight)) / 2
      let tall = (dist(r.topLeft, r.bottomLeft) + dist(r.topRight, r.bottomRight)) / 2
      return min(wide, tall) / max(wide, tall)
    }
    func area(_ r: VNRectangleObservation) -> CGFloat { r.boundingBox.width * r.boundingBox.height }

    // a rectangle covering nearly the whole photo is the photo's own edge, not the card
    // (the document finder returns that when it finds nothing, as in the simulator)
    let usable = candidates.filter { r in
      let c = CGPoint(x: r.boundingBox.midX, y: r.boundingBox.midY)
      return shape(r) > 0.62 && shape(r) < 0.8 && abs(c.x - 0.5) < 0.2 && abs(c.y - 0.5) < 0.2 && area(r) < 0.85
    }
    let biggest = usable.map(area).max() ?? 0
    let best = usable.filter { area($0) >= biggest * 0.6 }
      .min { abs(shape($0) - cardShape) < abs(shape($1) - cardShape) }
    let detail = "photo \(Int(pw))x\(Int(ph)), document finder \(doc.results?.count ?? 0), rectangle finder \(rects.results?.count ?? 0), card-shaped \(usable.count)"
    return (best, detail)
  }

  private func jpeg(_ image: CIImage, longSide: CGFloat, quality: CGFloat) throws -> (data: Data, size: CGSize) {
    let scale = min(1, longSide / max(image.extent.width, image.extent.height))
    let small = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    let space = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let data = ctx.jpegRepresentation(of: small, colorSpace: space,
      options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: quality]) else {
      throw CardCropError(description: "Couldn't save the cropped card.")
    }
    return (data, small.extent.size)
  }
}
