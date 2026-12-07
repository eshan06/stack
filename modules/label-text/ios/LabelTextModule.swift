import ExpoModulesCore
import ImageIO
import UIKit
import Vision

/// Reads the printed text in a photo with Apple Vision, on the phone. Only the text leaves
/// this module; the photo is never sent anywhere.
public class LabelTextModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LabelText")

    AsyncFunction("recognize") { (uri: String, promise: Promise) in
      guard let url = URL(string: uri), let data = try? Data(contentsOf: url),
            let image = UIImage(data: data), let cgImage = image.cgImage else {
        promise.reject("E_IMAGE", "Could not open the photo")
        return
      }
      let request = VNRecognizeTextRequest { request, error in
        if let error = error {
          promise.reject("E_VISION", error.localizedDescription)
          return
        }
        let observations = request.results as? [VNRecognizedTextObservation] ?? []
        // Boxes are normalized with the origin at the bottom left; flip y so it runs top down.
        let lines: [[String: Any]] = observations.compactMap { obs in
          guard let best = obs.topCandidates(1).first else { return nil }
          let box = obs.boundingBox
          return [
            "text": best.string,
            "x": box.minX,
            "y": 1 - box.maxY,
            "width": box.width,
            "height": box.height,
            "confidence": best.confidence,
          ]
        }
        promise.resolve(lines)
      }
      request.recognitionLevel = .accurate
      // Ingredient names and units are not dictionary words: correction would "fix" them.
      request.usesLanguageCorrection = false
      request.recognitionLanguages = ["en-US"]

      let handler = VNImageRequestHandler(cgImage: cgImage, orientation: Self.orientation(image.imageOrientation), options: [:])
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          try handler.perform([request])
        } catch {
          promise.reject("E_VISION", error.localizedDescription)
        }
      }
    }
  }

  private static func orientation(_ o: UIImage.Orientation) -> CGImagePropertyOrientation {
    switch o {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
  }
}
