import ExpoModulesCore
import UIKit

/// Shares an image to Instagram Stories the way Meta documents it for iOS: the image and two
/// background colours go on the pasteboard for five minutes, then the instagram-stories URL
/// opens Instagram with the app's Meta app ID as the source. Nothing else leaves the phone.
public class StoryShareModule: Module {
  private static let scheme = "instagram-stories://share"

  public func definition() -> ModuleDefinition {
    Name("StoryShare")

    // True when Instagram is installed and answers the Stories link.
    AsyncFunction("canShare") { () -> Bool in
      guard let url = URL(string: Self.scheme) else { return false }
      return UIApplication.shared.canOpenURL(url)
    }.runOnQueue(.main)

    AsyncFunction("share") { (appId: String, imageUri: String, topColor: String, bottomColor: String, promise: Promise) in
      guard let fileUrl = URL(string: imageUri), let data = try? Data(contentsOf: fileUrl) else {
        promise.reject("E_IMAGE", "Could not open the share card image")
        return
      }
      var components = URLComponents(string: Self.scheme)
      components?.queryItems = [URLQueryItem(name: "source_application", value: appId)]
      guard let url = components?.url, UIApplication.shared.canOpenURL(url) else {
        promise.resolve(false)
        return
      }
      let item: [String: Any] = [
        "com.instagram.sharedSticker.stickerImage": data,
        "com.instagram.sharedSticker.backgroundTopColor": topColor,
        "com.instagram.sharedSticker.backgroundBottomColor": bottomColor,
      ]
      UIPasteboard.general.setItems([item], options: [.expirationDate: Date().addingTimeInterval(5 * 60)])
      UIApplication.shared.open(url, options: [:]) { opened in
        promise.resolve(opened)
      }
    }.runOnQueue(.main)
  }
}
