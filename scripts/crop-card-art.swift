// Step 4: make card art from my test photos.
// Finds the card in each front photo (Apple's Vision rectangle finder), straightens it,
// and saves a small JPEG (600 px on its long side). The output has no location data: only pixels are written.
//
// Run from the repo root:
//   swift scripts/crop-card-art.swift test-cards <output folder>
// Cards it can't find are listed at the end and fall back to a centered crop.
import AppKit
import CoreImage
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count == 3 else { print("usage: crop-card-art.swift <test-cards dir> <out dir>"); exit(1) }
let inDir = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])
try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

let ctx = CIContext()
let longSide: CGFloat = 600
var fallbacks: [String] = []

func save(_ image: CIImage, to url: URL) throws {
  let scale = longSide / max(image.extent.width, image.extent.height)
  let small = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  try ctx.writeJPEGRepresentation(of: small, to: url, colorSpace: space,
    options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.8])
}

let files = try FileManager.default.contentsOfDirectory(atPath: inDir.path)
  .filter { $0.range(of: #"^card\d\d\.jpg$"#, options: .regularExpression) != nil }.sorted()

for name in files {
  let url = inDir.appendingPathComponent(name)
  // apply the photo's rotation so the card is upright
  guard let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else {
    print("\(name): can't read"); continue
  }
  let req = VNDetectRectanglesRequest()
  req.minimumAspectRatio = 0.5    // a card is about 0.71 wide:tall
  req.maximumAspectRatio = 0.9
  req.minimumSize = 0.2
  req.minimumConfidence = 0.3
  req.quadratureTolerance = 30
  req.maximumObservations = 5
  // the document finder copes better with fingers over the card's edges; the rectangle finder backs it up
  let doc = VNDetectDocumentSegmentationRequest()
  try VNImageRequestHandler(ciImage: image).perform([doc, req])

  let candidates = (doc.results ?? []) + (req.results ?? [])
  // keep rectangles that are card-shaped in real pixels and sit near the middle. Of the big ones,
  // take the one closest to a card's exact shape (2.5 x 3.5 in), so a toploader loses to the card inside it.
  let pw = image.extent.width, ph = image.extent.height
  func dist(_ a: CGPoint, _ b: CGPoint) -> CGFloat { hypot((a.x - b.x) * pw, (a.y - b.y) * ph) }
  func shape(_ r: VNRectangleObservation) -> CGFloat {
    let wide = (dist(r.topLeft, r.topRight) + dist(r.bottomLeft, r.bottomRight)) / 2
    let tall = (dist(r.topLeft, r.bottomLeft) + dist(r.topRight, r.bottomRight)) / 2
    return min(wide, tall) / max(wide, tall)
  }
  func area(_ r: VNRectangleObservation) -> CGFloat { r.boundingBox.width * r.boundingBox.height }
  let usable = candidates.filter { r in
    let c = CGPoint(x: r.boundingBox.midX, y: r.boundingBox.midY)
    return shape(r) > 0.62 && shape(r) < 0.8 && abs(c.x - 0.5) < 0.2 && abs(c.y - 0.5) < 0.2 && area(r) < 0.85
  }
  let biggest = usable.map(area).max() ?? 0
  let found = usable.filter { area($0) >= biggest * 0.6 }
    .min { abs(shape($0) - 0.714) < abs(shape($1) - 0.714) }

  let out = outDir.appendingPathComponent(name)
  if let r = found {
    let w = image.extent.width, h = image.extent.height
    func pt(_ p: CGPoint) -> CIVector { CIVector(x: p.x * w, y: p.y * h) }
    let straight = image.applyingFilter("CIPerspectiveCorrection", parameters: [
      "inputTopLeft": pt(r.topLeft), "inputTopRight": pt(r.topRight),
      "inputBottomLeft": pt(r.bottomLeft), "inputBottomRight": pt(r.bottomRight),
    ])
    // a sideways card stays sideways
    let card = straight.transformed(by: CGAffineTransform(translationX: -straight.extent.minX, y: -straight.extent.minY))
    try save(card, to: out)
    print("\(name): card found (confidence \(String(format: "%.2f", r.confidence)))")
  } else {
    // centered crop at card shape, 70% of the photo's width
    let w = image.extent.width * 0.7, h = w / 0.714
    let rect = CGRect(x: image.extent.midX - w / 2, y: image.extent.midY - h / 2, width: w, height: min(h, image.extent.height))
    let crop = image.cropped(to: rect)
    try save(crop.transformed(by: CGAffineTransform(translationX: -rect.minX, y: -rect.minY)), to: out)
    fallbacks.append(name)
    print("\(name): no card found, centered crop")
  }
}
print(fallbacks.isEmpty ? "All cards found." : "Centered crop used for: \(fallbacks.joined(separator: ", "))")
