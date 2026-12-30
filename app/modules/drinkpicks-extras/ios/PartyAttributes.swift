// The party-day countdown. The plugin copies this same file into the widget target, so both sides
// always agree on its shape (ActivityKit matches them by name).
import ActivityKit
import Foundation

struct PartyAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var startsAt: Date
    var covered: Int
    var total: Int
  }
  var partyId: String
}
