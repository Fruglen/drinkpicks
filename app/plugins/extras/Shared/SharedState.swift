// What the app shares with the widget and the iMessage app, through the App Group.
// Written by the app (modules/drinkpicks-extras). Kept small on purpose: no prices, notes or addresses.
import Foundation
import SwiftUI

let appGroup = "group.com.futuremk.drinkpicks"

struct SharedItem: Codable, Hashable {
  var id: String
  var name: String
  var qty: Int
  var unit: String?
  /// Someone already has this one (the host's bar, a gift or a claim).
  var covered: Bool
  var by: String?
}

struct SharedParty: Codable, Hashable {
  var id: String
  var title: String
  /// Milliseconds since 1970, as JavaScript writes it.
  var at: Double
  var mine: Bool
  var items: [SharedItem]
  var date: Date { Date(timeIntervalSince1970: at / 1000) }
}

struct SharedState: Codable {
  /// The person confirmed they are 21 or older and finished setup.
  var ok: Bool
  var me: String
  var bottles: Int
  var lowCount: Int
  var low: [String]
  var parties: [SharedParty]

  static let empty = SharedState(ok: false, me: "", bottles: 0, lowCount: 0, low: [], parties: [])

  static func load() -> SharedState {
    guard let text = UserDefaults(suiteName: appGroup)?.string(forKey: "shared"),
          let data = text.data(using: .utf8),
          let state = try? JSONDecoder().decode(SharedState.self, from: data) else { return .empty }
    return state
  }
}

extension Color {
  static let ink = Color(red: 0.078, green: 0.051, blue: 0.059)
  static let raised = Color(red: 0.173, green: 0.118, blue: 0.129)
  static let brass = Color(red: 0.773, green: 0.635, blue: 0.420)
  static let champagne = Color(red: 0.886, green: 0.804, blue: 0.643)
  static let cream = Color(red: 0.953, green: 0.918, blue: 0.875)
  static let mist = Color(red: 0.737, green: 0.678, blue: 0.639)
  static let wineRose = Color(red: 0.851, green: 0.561, blue: 0.592)
  static let emerald = Color(red: 0.137, green: 0.718, blue: 0.506)
}
