// Step 7: the card photo work, shared by the app (CardCropModule.swift) and the Mac test script
// (scripts/crop-report.swift), so both run the same code. Only Apple's CoreImage and Vision.
//
// * Find: Apple's document finder and rectangle finder suggest rectangles near the middle of
//   the photo. A raw card is 2.5 x 3.5 in (0.71 wide for 1 tall); a slab is taller (about 0.60).
//   A slab-shaped rectangle that holds a card-shaped one is a slab; otherwise the big
//   rectangle closest to a card's shape wins, so a toploader loses to the card inside it.
// * Straighten: perspective correction from the four corners.
// * Glare: bright, washed-out spots (all three colors near full, little color) bigger than specks.
// * Merge: a second photo is straightened by its own corners and lined up with the first
//   (Vision image registration). Each glare spot in the first photo is filled from the second,
//   after matching its brightness, and only where the second has no glare itself. Everything
//   else stays from the first photo. Nothing is painted or generated.
import CoreImage
import Foundation
import Vision

/// Four corners, 0...1, measured from the photo's top-left (as the app's screens draw them).
public struct CardCorners {
  public var topLeft: CGPoint, topRight: CGPoint, bottomRight: CGPoint, bottomLeft: CGPoint

  public init(topLeft: CGPoint, topRight: CGPoint, bottomRight: CGPoint, bottomLeft: CGPoint) {
    self.topLeft = topLeft; self.topRight = topRight; self.bottomRight = bottomRight; self.bottomLeft = bottomLeft
  }

  /// [x0, y0, x1, y1, x2, y2, x3, y3]: top-left, top-right, bottom-right, bottom-left.
  public init?(flat: [Double]) {
    guard flat.count == 8 else { return nil }
    func p(_ i: Int) -> CGPoint { CGPoint(x: flat[i], y: flat[i + 1]) }
    self.init(topLeft: p(0), topRight: p(2), bottomRight: p(4), bottomLeft: p(6))
  }

  public var flat: [Double] {
    [topLeft, topRight, bottomRight, bottomLeft].flatMap { [Double($0.x), Double($0.y)] }
  }

  // Vision measures from the bottom-left
  init(vision r: VNRectangleObservation) {
    func f(_ p: CGPoint) -> CGPoint { CGPoint(x: p.x, y: 1 - p.y) }
    self.init(topLeft: f(r.topLeft), topRight: f(r.topRight), bottomRight: f(r.bottomRight), bottomLeft: f(r.bottomLeft))
  }
}

public enum CardKind: String { case raw, slab }

public struct FoundCard {
  public let corners: CardCorners?   // nil: nothing card- or slab-shaped was found
  public let kind: CardKind
  public let detail: String          // what Vision found, for the dev log
}

public struct GlareCheck {
  public let fraction: Double        // share of the card covered by glare, 0...1
  public var hasGlare: Bool { fraction >= CardImaging.glareLimit }
}

public final class CardImaging {
  public static let rawShape: CGFloat = 2.5 / 3.5   // 0.714
  public static let slabShape: CGFloat = 0.61       // PSA 3.31 x 5.37 in; BGS and SGC are close
  /// Glare covering at least this share of the card asks for a second photo (0.3%).
  public static let glareLimit = 0.003

  let ctx = CIContext(options: [.workingColorSpace: CGColorSpace(name: CGColorSpace.sRGB)!])

  public init() {}

  // MARK: load

  public func load(_ url: URL) throws -> CIImage {
    // apply the photo's rotation so the card is upright
    guard let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else {
      throw CardImagingError("Can't read the photo.")
    }
    // start at 0,0 so corner math is simple
    return image.transformed(by: CGAffineTransform(translationX: -image.extent.minX, y: -image.extent.minY))
  }

  // MARK: find

  public func find(in image: CIImage) throws -> FoundCard {
    let rects = VNDetectRectanglesRequest()
    rects.minimumAspectRatio = 0.45
    rects.maximumAspectRatio = 0.9
    rects.minimumSize = 0.2
    rects.minimumConfidence = 0.3
    rects.quadratureTolerance = 30
    rects.maximumObservations = 8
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
    func holds(_ outer: VNRectangleObservation, _ inner: VNRectangleObservation) -> Bool {
      outer.boundingBox.insetBy(dx: -0.02, dy: -0.02).contains(inner.boundingBox)
    }

    // near the middle, not the photo's own edge (the document finder returns that when it finds nothing)
    let usable = candidates.filter { r in
      let c = CGPoint(x: r.boundingBox.midX, y: r.boundingBox.midY)
      return shape(r) > 0.52 && shape(r) < 0.8 && abs(c.x - 0.5) < 0.22 && abs(c.y - 0.5) < 0.22 && area(r) < 0.9
    }
    let rawLike = usable.filter { shape($0) >= 0.665 }
    let slabLike = usable.filter { shape($0) < 0.665 }

    let biggestRaw = rawLike.map(area).max() ?? 0
    let bestRaw = rawLike.filter { area($0) >= biggestRaw * 0.6 }
      .min { abs(shape($0) - Self.rawShape) < abs(shape($1) - Self.rawShape) }
    let bestSlab = slabLike.max { area($0) < area($1) }

    let detail = "photo \(Int(pw))x\(Int(ph)), document finder \(doc.results?.count ?? 0), "
      + "rectangle finder \(rects.results?.count ?? 0), card-shaped \(rawLike.count), slab-shaped \(slabLike.count)"

    // a slab: slab-shaped and either the only find or holding the card-shaped one (the card in its window)
    if let slab = bestSlab, bestRaw == nil || (holds(slab, bestRaw!) && area(slab) > area(bestRaw!) * 1.2) {
      // alone and only a little tall, it's a raw card seen at an angle, not a slab
      let kind: CardKind = bestRaw != nil || shape(slab) < 0.6 ? .slab : .raw
      return FoundCard(corners: CardCorners(vision: slab), kind: kind, detail: detail + " -> \(kind == .slab ? "slab" : "card")")
    }
    if let raw = bestRaw {
      return FoundCard(corners: CardCorners(vision: raw), kind: .raw, detail: detail + " -> card")
    }
    return FoundCard(corners: nil, kind: .raw, detail: detail + " -> nothing, middle of photo")
  }

  /// Corners for a centered card-shaped box, 70% of the photo's width (when nothing is found).
  public func centeredCorners(for image: CIImage) -> CardCorners {
    let w = image.extent.width, h = image.extent.height
    let cw = 0.7
    let ch = min(1, (w * 0.7 / Self.rawShape) / h)
    let x0 = (1 - cw) / 2, y0 = (1 - ch) / 2
    return CardCorners(topLeft: CGPoint(x: x0, y: y0), topRight: CGPoint(x: x0 + cw, y: y0),
                       bottomRight: CGPoint(x: x0 + cw, y: y0 + ch), bottomLeft: CGPoint(x: x0, y: y0 + ch))
  }

  // MARK: straighten

  public func straighten(_ image: CIImage, _ c: CardCorners) -> CIImage {
    let w = image.extent.width, h = image.extent.height
    // CoreImage measures from the bottom-left
    func pt(_ p: CGPoint) -> CIVector { CIVector(x: p.x * w, y: (1 - p.y) * h) }
    let straight = image.applyingFilter("CIPerspectiveCorrection", parameters: [
      "inputTopLeft": pt(c.topLeft), "inputTopRight": pt(c.topRight),
      "inputBottomLeft": pt(c.bottomLeft), "inputBottomRight": pt(c.bottomRight),
    ])
    return straight.transformed(by: CGAffineTransform(translationX: -straight.extent.minX, y: -straight.extent.minY))
  }

  // MARK: glare

  /// White where the card has glare: bright in all three colors with little color, specks removed.
  func glareMask(_ card: CIImage) -> CIImage {
    // brightness of the darkest channel: a pixel is washed out only when all three are near full
    // (so it also has little color)
    let r = channel(card, 0), g = channel(card, 1), b = channel(card, 2)
    let darkest = r.applyingFilter("CIMinimumCompositing", parameters: [kCIInputBackgroundImageKey: g])
      .applyingFilter("CIMinimumCompositing", parameters: [kCIInputBackgroundImageKey: b])
    // glare clips: 1 where the darkest channel is at least 0.985, ramping up from 0.97.
    // White printed areas (jerseys, borders, text) stay below that in a normal photo.
    let bright = darkest.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": CIVector(x: 66, y: 0, z: 0, w: 0),
      "inputGVector": CIVector(x: 66, y: 0, z: 0, w: 0),
      "inputBVector": CIVector(x: 66, y: 0, z: 0, w: 0),
      "inputBiasVector": CIVector(x: -64, y: -64, z: -64, w: 1),
    ]).applyingFilter("CIColorClamp")
    // remove specks and sparkle (refractor and Storm patterns), then grow back what's left:
    // glare is a patch, at least about 1% of the card's width across
    let radius = max(2, card.extent.width / 200)
    return bright
      .applyingFilter("CIMorphologyMinimum", parameters: [kCIInputRadiusKey: radius])
      .applyingFilter("CIMorphologyMaximum", parameters: [kCIInputRadiusKey: radius])
      .cropped(to: card.extent)
  }

  private func channel(_ image: CIImage, _ i: Int) -> CIImage {
    let v = [CIVector(x: 1, y: 0, z: 0, w: 0), CIVector(x: 0, y: 1, z: 0, w: 0), CIVector(x: 0, y: 0, z: 1, w: 0)][i]
    return image.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": v, "inputGVector": v, "inputBVector": v,
      "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
    ])
  }

  /// Average of the red channel of a mask (0...1) over the whole image.
  public func average(_ image: CIImage) -> [Double] {
    var px = [Float](repeating: 0, count: 4)
    let avg = image.applyingFilter("CIAreaAverage", parameters: [kCIInputExtentKey: CIVector(cgRect: image.extent)])
    ctx.render(avg, toBitmap: &px, rowBytes: 16, bounds: CGRect(x: 0, y: 0, width: 1, height: 1),
               format: .RGBAf, colorSpace: nil)
    return px.map(Double.init)
  }

  /// The glare mask at 600 px, for the Mac report.
  public func glarePicture(_ card: CIImage) -> CIImage { glareMask(small(card, 600) ?? card) }

  public func checkGlare(_ card: CIImage) -> GlareCheck {
    GlareCheck(fraction: average(small(card, 600).map(glareMask) ?? glareMask(card))[0])
  }

  private func small(_ image: CIImage, _ longSide: CGFloat) -> CIImage? {
    let scale = longSide / max(image.extent.width, image.extent.height)
    guard scale < 1 else { return nil }
    return image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
  }

  // MARK: merge

  public struct Merged {
    public let card: CIImage
    public let filled: Double     // share of the card filled from the second photo
    public let leftover: Double   // glare that is in both photos, so it stays
    public let aligned: String    // how the second photo was lined up, for the dev log
    public let linedUp: Bool      // false: the photos didn't match around the glare, so nothing was filled
    public let ringDiff: Double   // how different they are on clean card just around the glare (0-1)
  }

  /// Around the glare the two photos must show the same card: past this difference they don't line up.
  public static let lineUpLimit = 0.03

  /// Fill the first card's glare from the second card. Both are straightened by their own corners.
  public func merge(_ first: CIImage, _ second: CIImage) throws -> Merged {
    // same size as the first
    let sx = first.extent.width / second.extent.width, sy = first.extent.height / second.extent.height
    var other = second.transformed(by: CGAffineTransform(scaleX: sx, y: sy))

    // line it up: Vision's registration, kept only if it lines up better than the corners alone
    var aligned = "corners only"
    let before = difference(first, other)
    if let warped = try? register(other, to: first) {
      let after = difference(first, warped)
      if after < before * 0.95 { other = warped; aligned = String(format: "registered (diff %.3f -> %.3f)", before, after) }
    }

    let glareA = glareMask(first), glareB = glareMask(other)
    // fill where the first has glare and the second doesn't
    let fill = glareA.applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: invert(glareB)])
    let both = glareA.applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: glareB])

    // match brightness and color using the area that's clean in both photos
    let clean = invert(glareA.applyingFilter("CIMaximumCompositing", parameters: [kCIInputBackgroundImageKey: glareB]))
    let a = maskedAverage(first, clean), b = maskedAverage(other, clean)
    let gain = (0..<3).map { b[$0] > 0.01 ? min(2, max(0.5, a[$0] / b[$0])) : 1 }
    let matched = other.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": CIVector(x: gain[0], y: 0, z: 0, w: 0),
      "inputGVector": CIVector(x: 0, y: gain[1], z: 0, w: 0),
      "inputBVector": CIVector(x: 0, y: 0, z: gain[2], w: 0),
    ])

    // the glow around a spot isn't pure white, but it is brighter than the same place in the
    // second photo: near each spot, also take pixels that are brighter in the first photo
    let near = fill.applyingFilter("CIMorphologyMaximum", parameters: [kCIInputRadiusKey: first.extent.width / 18])
    // CISubtractBlendMode gives background minus input: first minus second
    let brighter = matched.applyingFilter("CISubtractBlendMode", parameters: [kCIInputBackgroundImageKey: first])
      .applyingFilter("CIColorMatrix", parameters: [   // average of the three, then a ramp from 0.03 to 0.08
        "inputRVector": CIVector(x: 6.67, y: 6.67, z: 6.67, w: 0),
        "inputGVector": CIVector(x: 6.67, y: 6.67, z: 6.67, w: 0),
        "inputBVector": CIVector(x: 6.67, y: 6.67, z: 6.67, w: 0),
        "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0),
        "inputBiasVector": CIVector(x: -0.6, y: -0.6, z: -0.6, w: 1),
      ]).applyingFilter("CIColorClamp")
    let glow = brighter.applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: near])

    // soften the edge so the fill doesn't show a seam
    let soft = max(2, first.extent.width / 150)
    let mask = fill.applyingFilter("CIMaximumCompositing", parameters: [kCIInputBackgroundImageKey: glow])
      .applyingFilter("CIMorphologyMaximum", parameters: [kCIInputRadiusKey: soft])
      .clampedToExtent()
      .applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: soft])
      .cropped(to: first.extent)

    // safety check: on clean card in a ring just outside each spot (past its glow), the lined-up
    // second photo must match the first. If it doesn't, filling would paste the wrong part of the
    // card, so the first photo is kept untouched instead.
    let w = first.extent.width
    let outer = fill.applyingFilter("CIMorphologyMaximum", parameters: [kCIInputRadiusKey: w / 9])
    let inner = fill.applyingFilter("CIMorphologyMaximum", parameters: [kCIInputRadiusKey: w / 18])
    let ring = outer.applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: invert(inner)])
      .applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: clean])
      .cropped(to: first.extent)
    // glow makes the first photo brighter near a spot, so only count where the second is brighter:
    // a wrong line-up does that in about half the places, a right one almost nowhere
    let diff = first.applyingFilter("CISubtractBlendMode", parameters: [kCIInputBackgroundImageKey: matched]).cropped(to: first.extent)
    let ringArea = average(ring)[0]
    let ringDiff = ringArea > 0.0005 ? maskedAverage(diff, ring).reduce(0, +) / 3 : 1
    let filledShare = average(fill)[0]
    let linedUp = filledShare == 0 || ringDiff <= Self.lineUpLimit

    let card = linedUp ? matched.applyingFilter("CIBlendWithMask", parameters: [
      kCIInputBackgroundImageKey: first, kCIInputMaskImageKey: mask,
    ]).cropped(to: first.extent) : first

    return Merged(card: card, filled: linedUp ? filledShare : 0, leftover: linedUp ? average(both)[0] : average(glareA)[0],
                  aligned: aligned, linedUp: linedUp, ringDiff: ringDiff)
  }

  private func invert(_ mask: CIImage) -> CIImage {
    mask.applyingFilter("CIColorInvert").applyingFilter("CIColorMatrix", parameters: [
      "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 0), "inputBiasVector": CIVector(x: 0, y: 0, z: 0, w: 1),
    ])
  }

  /// Average color of an image where the mask is white.
  private func maskedAverage(_ image: CIImage, _ mask: CIImage) -> [Double] {
    let m = average(mask)[0]
    guard m > 0.001 else { return [1, 1, 1] }
    let masked = image.applyingFilter("CIMultiplyCompositing", parameters: [kCIInputBackgroundImageKey: mask])
    return average(masked).prefix(3).map { $0 / m }
  }

  /// Mean difference between two same-size pictures (small copies, so it's quick).
  private func difference(_ a: CIImage, _ b: CIImage) -> Double {
    let diff = a.applyingFilter("CIDifferenceBlendMode", parameters: [kCIInputBackgroundImageKey: b]).cropped(to: a.extent)
    let v = average(diff)
    return (v[0] + v[1] + v[2]) / 3
  }

  /// Line `moving` up with `fixed` using Vision's homographic registration.
  private func register(_ moving: CIImage, to fixed: CIImage) throws -> CIImage {
    let req = VNHomographicImageRegistrationRequest(targetedCIImage: moving)
    try VNImageRequestHandler(ciImage: fixed).perform([req])
    guard let obs = req.results?.first as? VNImageHomographicAlignmentObservation else {
      throw CardImagingError("No alignment.")
    }
    let m = obs.warpTransform
    func map(_ p: CGPoint) -> CIVector {
      let x = Float(p.x), y = Float(p.y)
      let X = m.columns.0.x * x + m.columns.1.x * y + m.columns.2.x
      let Y = m.columns.0.y * x + m.columns.1.y * y + m.columns.2.y
      let W = m.columns.0.z * x + m.columns.1.z * y + m.columns.2.z
      return CIVector(x: CGFloat(X / W), y: CGFloat(Y / W))
    }
    let e = moving.extent
    return moving.applyingFilter("CIPerspectiveTransform", parameters: [
      "inputTopLeft": map(CGPoint(x: e.minX, y: e.maxY)), "inputTopRight": map(CGPoint(x: e.maxX, y: e.maxY)),
      "inputBottomLeft": map(CGPoint(x: e.minX, y: e.minY)), "inputBottomRight": map(CGPoint(x: e.maxX, y: e.minY)),
    ]).cropped(to: fixed.extent)
  }

  // MARK: save

  public func jpeg(_ image: CIImage, longSide: CGFloat, quality: CGFloat) throws -> (data: Data, size: CGSize) {
    let scale = min(1, longSide / max(image.extent.width, image.extent.height))
    let sized = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    let space = CGColorSpace(name: CGColorSpace.sRGB)!
    // only pixels are written: no location or other photo data
    guard let data = ctx.jpegRepresentation(of: sized, colorSpace: space,
      options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: quality]) else {
      throw CardImagingError("Couldn't save the cropped card.")
    }
    return (data, sized.extent.size)
  }
}

public struct CardImagingError: Error, CustomStringConvertible {
  public let description: String
  public init(_ d: String) { description = d }
}
