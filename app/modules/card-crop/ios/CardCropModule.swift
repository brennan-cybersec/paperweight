// The app's bridge to CardImaging.swift (crop, slab or raw, glare check, glare merge).
// scripts/crop-report.swift runs the same CardImaging code on the Mac.
// Output JPEGs carry no location data: only pixels are written.
import CoreImage
import ExpoModulesCore
import Foundation

public class CardCropModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CardCrop")

    // find the card (or use the corners I dragged), straighten it, check it for glare
    AsyncFunction("cropCard") { (uri: String, corners: [Double]?) -> [String: Any] in
      try CardCropper().crop(uri: uri, corners: corners)
    }

    // fill the first photo's glare from a second photo of the same card
    AsyncFunction("mergeGlare") { (firstUri: String, firstCorners: [Double]?, secondUri: String, secondCorners: [Double]?) -> [String: Any] in
      try CardCropper().merge(firstUri: firstUri, firstCorners: firstCorners, secondUri: secondUri, secondCorners: secondCorners)
    }
  }
}

final class CardCropper {
  private let imaging = CardImaging()

  private func fileURL(_ uri: String) throws -> URL {
    guard let url = URL(string: uri), url.isFileURL || uri.hasPrefix("/") else {
      throw CardImagingError("Not a file: \(uri)")
    }
    return url.isFileURL ? url : URL(fileURLWithPath: uri)
  }

  /// The photo, its card corners (mine if I dragged them) and the straightened card.
  private func straightened(_ uri: String, _ flat: [Double]?) throws
    -> (photo: CIImage, card: CIImage, corners: CardCorners, found: FoundCard?) {
    let photo = try imaging.load(fileURL(uri))
    if let mine = flat.flatMap(CardCorners.init(flat:)) {
      return (photo, imaging.straighten(photo, mine), mine, nil)
    }
    let found = try imaging.find(in: photo)
    let corners = found.corners ?? imaging.centeredCorners(for: photo)
    return (photo, imaging.straighten(photo, corners), corners, found)
  }

  func crop(uri: String, corners: [Double]?) throws -> [String: Any] {
    let s = try straightened(uri, corners)
    let glare = imaging.checkGlare(s.card)
    var out = try pictures(s.card)
    out["found"] = corners != nil || s.found?.corners != nil
    out["kind"] = (s.found?.kind ?? .raw).rawValue
    out["corners"] = s.corners.flat
    out["photoWidth"] = Int(s.photo.extent.width)
    out["photoHeight"] = Int(s.photo.extent.height)
    out["glare"] = glare.fraction
    out["hasGlare"] = glare.hasGlare
    out["detail"] = s.found?.detail ?? "corners set by hand"
    return out
  }

  func merge(firstUri: String, firstCorners: [Double]?, secondUri: String, secondCorners: [Double]?) throws -> [String: Any] {
    let a = try straightened(firstUri, firstCorners)
    let b = try straightened(secondUri, secondCorners)
    let merged = try imaging.merge(a.card, b.card)
    let glare = imaging.checkGlare(merged.card)
    var out = try pictures(merged.card)
    out["found"] = firstCorners != nil || a.found?.corners != nil
    out["kind"] = (a.found?.kind ?? .raw).rawValue
    out["corners"] = a.corners.flat
    out["photoWidth"] = Int(a.photo.extent.width)
    out["photoHeight"] = Int(a.photo.extent.height)
    out["glare"] = glare.fraction
    out["hasGlare"] = glare.hasGlare
    out["filled"] = merged.filled
    out["leftover"] = merged.leftover
    out["linedUp"] = merged.linedUp
    out["detail"] = "merged two photos: filled \(String(format: "%.2f", merged.filled * 100))% of the card, "
      + "glare in both \(String(format: "%.2f", merged.leftover * 100))%, \(merged.aligned), "
      + "around the glare \(String(format: "%.3f", merged.ringDiff)) (limit \(CardImaging.lineUpLimit))\(merged.linedUp ? "" : ": not lined up, kept the first photo")"
    return out
  }

  /// A 1568 px JPEG for Claude and a 1200 px one for the card's art (saved to a temp file too).
  private func pictures(_ card: CIImage) throws -> [String: Any] {
    let read = try imaging.jpeg(card, longSide: 1568, quality: 0.85)
    let art = try imaging.jpeg(card, longSide: 1200, quality: 0.82)
    let artURL = FileManager.default.temporaryDirectory.appendingPathComponent("card-\(UUID().uuidString).jpg")
    try art.data.write(to: artURL)
    return [
      "readBase64": read.data.base64EncodedString(),
      "artUri": artURL.absoluteString,
      "artBase64": art.data.base64EncodedString(),
      "width": Int(art.size.width),
      "height": Int(art.size.height),
    ]
  }
}
