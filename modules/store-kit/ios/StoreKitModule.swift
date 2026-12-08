import ExpoModulesCore
import StoreKit
import UIKit

/// The subscription through StoreKit 2, for builds without a RevenueCat key: local StoreKit
/// testing in the simulator, with the configuration file in `store/Stack.storekit`. Only verified
/// transactions count. Every transaction is finished once it is seen, and every change to one,
/// a renewal, a cancellation or a refund, is reported as `onChange`.
public class StoreKitModule: Module {
  private var updates: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("StackStoreKit")

    Events("onChange")

    OnCreate {
      #if DEBUG && targetEnvironment(simulator)
      LocalStoreKit.start()
      #endif
      // Apple asks apps to listen for transactions from launch, so none made elsewhere
      // (a renewal, Ask to Buy, a purchase on another device) is missed.
      self.updates = Task.detached { [weak self] in
        for await result in StoreKit.Transaction.updates {
          if case .verified(let transaction) = result {
            await transaction.finish()
          }
          self?.sendEvent("onChange", [:])
        }
      }
    }

    OnDestroy {
      self.updates?.cancel()
    }

    AsyncFunction("products") { (ids: [String]) async throws -> [[String: Any]] in
      let products = try await Product.products(for: ids)
      var out: [[String: Any]] = []
      for product in products {
        var entry: [String: Any] = [
          "id": product.id,
          "displayName": product.displayName,
          "displayPrice": product.displayPrice,
          "price": NSDecimalNumber(decimal: product.price).doubleValue,
          "currency": product.priceFormatStyle.currencyCode,
        ]
        if let subscription = product.subscription {
          entry["period"] = Self.period(subscription.subscriptionPeriod)
          entry["introEligible"] = await subscription.isEligibleForIntroOffer
          if let intro = subscription.introductoryOffer {
            entry["intro"] = [
              "mode": Self.mode(intro.paymentMode),
              "period": Self.period(intro.period),
              "periodCount": intro.periodCount,
              "displayPrice": intro.displayPrice,
            ]
          }
        }
        out.append(entry)
      }
      return out
    }

    AsyncFunction("purchase") { (id: String) async throws -> String in
      guard let product = try await Product.products(for: [id]).first else { return "unavailable" }
      let result: Product.PurchaseResult
      if let scene = await Self.scene() {
        result = try await product.purchase(confirmIn: scene)
      } else {
        result = try await product.purchase()
      }
      switch result {
      case .success(let verification):
        guard case .verified(let transaction) = verification else { return "unverified" }
        await transaction.finish()
        return "purchased"
      case .userCancelled:
        return "cancelled"
      case .pending:
        return "pending"
      @unknown default:
        return "cancelled"
      }
    }

    AsyncFunction("status") { (ids: [String]) async -> [String: Any] in
      await Self.status(ids)
    }

    // Restore: asks the App Store for this Apple Account's transactions, then reads them.
    AsyncFunction("restore") { (ids: [String]) async throws -> [String: Any] in
      try await AppStore.sync()
      return await Self.status(ids)
    }

    // Development builds on the simulator: "reset" forgets every local test purchase, "cancel"
    // turns off renewal as cancelling in Settings would, "expire" ends the subscription now
    // (src/data/devPass.ts). Anywhere else it does nothing.
    AsyncFunction("localTesting") { (action: String, ids: [String]) -> Bool in
      #if DEBUG && targetEnvironment(simulator)
      return LocalStoreKit.run(action, ids)
      #else
      return false
      #endif
    }

    // Apple's own sheet to change plan or cancel; it works in StoreKit testing too.
    AsyncFunction("manage") { () async throws -> Bool in
      guard let scene = await Self.scene() else { return false }
      try await AppStore.showManageSubscriptions(in: scene)
      return true
    }
  }

  /// The newest verified, unrevoked subscription among `ids`, with whether it renews and whether
  /// it is a free trial; and whether this Apple Account ever had one, for "Your free week is up".
  private static func status(_ ids: [String]) async -> [String: Any] {
    var current: StoreKit.Transaction?
    for await result in StoreKit.Transaction.currentEntitlements {
      guard case .verified(let transaction) = result, ids.contains(transaction.productID),
            transaction.revocationDate == nil else { continue }
      if current == nil || (transaction.expirationDate ?? .distantFuture) > (current?.expirationDate ?? .distantFuture) {
        current = transaction
      }
    }
    var ever = current != nil
    if !ever {
      for await result in StoreKit.Transaction.all {
        if case .verified(let transaction) = result, ids.contains(transaction.productID) {
          ever = true
          break
        }
      }
    }
    guard let transaction = current else {
      return ["active": false, "ever": ever]
    }
    var willRenew = true
    if let group = transaction.subscriptionGroupID,
       let statuses = try? await Product.SubscriptionInfo.status(for: group) {
      for status in statuses {
        if case .verified(let renewal) = status.renewalInfo,
           case .verified(let owned) = status.transaction, owned.originalID == transaction.originalID {
          willRenew = renewal.willAutoRenew
        }
      }
    }
    var out: [String: Any] = [
      "active": true,
      "ever": true,
      "productId": transaction.productID,
      "willRenew": willRenew,
      "trial": transaction.offer?.type == .introductory && transaction.offer?.paymentMode == .freeTrial,
      "sandbox": transaction.environment != AppStore.Environment.production,
    ]
    if let expires = transaction.expirationDate {
      out["expiresAt"] = expires.timeIntervalSince1970 * 1000
    }
    return out
  }

  private static func period(_ period: Product.SubscriptionPeriod) -> [String: Any] {
    let unit: String
    switch period.unit {
    case .day: unit = "day"
    case .week: unit = "week"
    case .month: unit = "month"
    case .year: unit = "year"
    @unknown default: unit = "day"
    }
    return ["unit": unit, "value": period.value]
  }

  private static func mode(_ mode: Product.SubscriptionOffer.PaymentMode) -> String {
    switch mode {
    case .freeTrial: return "free"
    case .payAsYouGo: return "payAsYouGo"
    case .payUpFront: return "payUpFront"
    default: return "other"
    }
  }

  @MainActor
  private static func scene() -> UIWindowScene? {
    UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .first { $0.activationState == .foregroundActive }
      ?? UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
  }
}

#if DEBUG && targetEnvironment(simulator)
/// Local StoreKit testing in a debug build on the simulator, however the app was launched (by
/// `expo run:ios`, the home screen or Maestro): an SKTestSession on the repo's
/// `store/Stack.storekit`, the same products, prices and free week as App Store Connect will have.
/// Xcode's own way, the scheme's StoreKit configuration, applies only when Xcode runs the app.
/// The simulator reads the file straight from this checkout, so a release build carries none of it.
private enum LocalStoreKit {
  private static var session: NSObject?

  static func start() {
    guard session == nil else { return }
    let file = URL(fileURLWithPath: #filePath)
      .deletingLastPathComponent()  // ios
      .deletingLastPathComponent()  // store-kit
      .deletingLastPathComponent()  // modules
      .deletingLastPathComponent()  // the app
      .appendingPathComponent("store/Stack.storekit")
    guard FileManager.default.fileExists(atPath: file.path),
          dlopen("/Developer/Library/Frameworks/StoreKitTest.framework/StoreKitTest", RTLD_NOW) != nil,
          let type = NSClassFromString("SKTestSession") as? NSObject.Type else {
      NSLog("[StackStoreKit] local StoreKit testing is off: no configuration or StoreKitTest")
      return
    }
    // The session asks XCTest which app it tests; outside a test run, the answer is this app.
    let ask = NSSelectorFromString("bundleID")
    guard let asked = class_getInstanceMethod(type, ask) else { return }
    let mine: @convention(block) (AnyObject) -> NSString = { _ in (Bundle.main.bundleIdentifier ?? "") as NSString }
    method_setImplementation(asked, imp_implementationWithBlock(mine))
    typealias Make = @convention(c) (AnyObject, Selector, NSURL, UnsafeMutableRawPointer?) -> NSObject?
    let select = NSSelectorFromString("initWithContentsOfURL:error:")
    guard let blank = type.perform(NSSelectorFromString("alloc"))?.takeUnretainedValue(),
          let method = (blank as AnyObject).method(for: select) else { return }
    let make = unsafeBitCast(method, to: Make.self)
    session = make(blank, select, file as NSURL, nil)
    NSLog("[StackStoreKit] local StoreKit testing on %@: %@", file.path, session == nil ? "failed" : "ready")
  }

  static func run(_ action: String, _ ids: [String]) -> Bool {
    guard let session else { return false }
    switch action {
    case "reset":
      session.perform(NSSelectorFromString("clearTransactions"))
      return true
    case "cancel":
      // The newest test purchase of these plans: renewal off, as a cancellation does.
      typealias Cancel = @convention(c) (AnyObject, Selector, UInt, UnsafeMutableRawPointer?) -> Bool
      let all = session.perform(NSSelectorFromString("allTransactions"))?.takeUnretainedValue() as? [NSObject] ?? []
      let mine = all.filter { ids.contains(($0.value(forKey: "productIdentifier") as? String) ?? "") }
      guard let newest = mine.compactMap({ $0.value(forKey: "identifier") as? UInt }).max() else { return false }
      let select = NSSelectorFromString("disableAutoRenewForTransactionWithIdentifier:error:")
      guard let method = session.method(for: select) else { return false }
      return unsafeBitCast(method, to: Cancel.self)(session, select, newest, nil)
    case "expire":
      typealias Expire = @convention(c) (AnyObject, Selector, NSString, UnsafeMutableRawPointer?) -> Bool
      let select = NSSelectorFromString("expireSubscriptionWithProductIdentifier:error:")
      guard let method = session.method(for: select) else { return false }
      let expire = unsafeBitCast(method, to: Expire.self)
      return ids.map { expire(session, select, $0 as NSString, nil) }.contains(true)
    default:
      return false
    }
  }
}
#endif
