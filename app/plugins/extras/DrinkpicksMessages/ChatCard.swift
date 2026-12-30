// The drink list inside an iMessage card. The list travels in the message itself: nothing goes to
// our server. Everyone's answers are merged by time, so two people answering at once both count.
import Foundation

struct ChatItem: Codable, Hashable, Identifiable {
  var i: String        // item id
  var n: String        // name
  var q: Int           // how many
  var u: String?       // unit
  var c: Bool          // the host already has it covered
  var b: String?       // who brings it
  var k: String?       // that person's key on this phone, so only they can give it back
  var t: Double = 0    // when that was said
  var id: String { i }
  var taken: Bool { c || b != nil }
}

struct ChatCard: Codable, Hashable {
  var p: String        // party id
  var h: String        // party title
  var d: Double        // party date, ms
  var s: [ChatItem]

  /// MSMessage links are limited to 5,000 characters.
  static let maxItems = 20
  static let maxLink = 4900

  init(party: SharedParty) {
    p = party.id
    h = String(party.title.prefix(60))
    d = party.at
    s = party.items.prefix(Self.maxItems).map {
      ChatItem(i: $0.id, n: String($0.name.prefix(40)), q: $0.qty, u: $0.unit.map { String($0.prefix(12)) }, c: $0.covered && $0.by == nil, b: $0.by.map { String($0.prefix(24)) }, k: nil)
    }
  }

  init?(url: URL?) {
    guard let fragment = url?.fragment, fragment.hasPrefix("m="), fragment.count <= 5000 else { return nil }
    var text = String(fragment.dropFirst(2)).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    while text.count % 4 != 0 { text += "=" }
    guard let data = Data(base64Encoded: text), let card = try? JSONDecoder().decode(ChatCard.self, from: data), card.s.count <= Self.maxItems else { return nil }
    self = card
  }

  /// The list sits after "#", which browsers never send to a website.
  var url: URL? {
    var copy = self
    while true {
      guard let data = try? JSONEncoder().encode(copy) else { return nil }
      let text = data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
      if text.count <= Self.maxLink { return URL(string: "https://drinkpicks.vercel.app/#m=\(text)") }
      guard !copy.s.isEmpty else { return nil }
      copy.s.removeLast()
    }
  }

  var covered: Int { s.filter(\.taken).count }
  var date: Date { Date(timeIntervalSince1970: d / 1000) }

  mutating func merge(_ other: ChatCard) {
    for o in other.s {
      guard let at = s.firstIndex(where: { $0.i == o.i }), o.t > s[at].t else { continue }
      s[at].b = o.b
      s[at].k = o.k
      s[at].t = o.t
    }
  }
}

enum ChatStore {
  static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

  /// A random key for this phone. Not linked to the person or the account.
  static var myKey: String {
    if let k = defaults?.string(forKey: "chat_key") { return k }
    let k = String(UUID().uuidString.prefix(8))
    defaults?.set(k, forKey: "chat_key")
    return k
  }

  /// Merge with what this phone saw before, remember it, and hand the host's app the answers.
  static func reconcile(_ card: ChatCard, isHost: Bool) -> ChatCard {
    var merged = card
    let key = "chat_\(card.p)"
    if let data = defaults?.data(forKey: key), let old = try? JSONDecoder().decode(ChatCard.self, from: data) { merged.merge(old) }
    if let data = try? JSONEncoder().encode(merged) { defaults?.set(data, forKey: key) }
    if isHost {
      var inbox = (defaults?.dictionary(forKey: "chat_claims") as? [String: String]) ?? [:]
      let answers = merged.s.filter { $0.t > 0 }.map { ["id": $0.i, "by": $0.b ?? "", "at": $0.t] as [String: Any] }
      if !answers.isEmpty, let data = try? JSONSerialization.data(withJSONObject: answers), let text = String(data: data, encoding: .utf8) {
        inbox[card.p] = text
        defaults?.set(inbox, forKey: "chat_claims")
      }
    }
    return merged
  }
}
