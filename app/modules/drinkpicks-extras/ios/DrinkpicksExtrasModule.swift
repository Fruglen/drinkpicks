import ActivityKit
import ExpoModulesCore
import WidgetKit

private let appGroup = "group.com.futuremk.drinkpicks"

struct CountdownRecord: Record {
  @Field var partyId: String = ""
  @Field var title: String = ""
  @Field var startsAt: Double = 0
  /// When the countdown should appear, in ms. Now or earlier means right away.
  @Field var showAt: Double = 0
  @Field var covered: Int = 0
  @Field var total: Int = 0
}

public class DrinkpicksExtrasModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DrinkpicksExtras")

    /// What the widget and the iMessage app show. Null wipes everything (Delete all my data).
    Function("setShared") { (json: String?) in
      let defaults = UserDefaults(suiteName: appGroup)
      if let json {
        guard defaults?.string(forKey: "shared") != json else { return }
        defaults?.set(json, forKey: "shared")
      } else {
        defaults?.removePersistentDomain(forName: appGroup)
      }
      WidgetCenter.shared.reloadAllTimelines()
    }

    /// Answers from the group chat: party id to a JSON list of { id, by, at }.
    Function("chatClaims") { () -> [String: String] in
      (UserDefaults(suiteName: appGroup)?.dictionary(forKey: "chat_claims") as? [String: String]) ?? [:]
    }

    /// "Make it 3D": the bottle in a photo on a see-through background. Null when nothing stands out.
    AsyncFunction("cutOutBottle") { (photo: URL) -> String? in
      guard #available(iOS 17.0, *) else { return nil }
      return try? BottleCutout.make(from: photo).absoluteString
    }

    AsyncFunction("setCountdown") { (next: CountdownRecord?) async in
      await Self.sync(next)
    }
  }

  private static func sync(_ next: CountdownRecord?) async {
    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
    let running = Activity<PartyAttributes>.activities.filter { $0.activityState != .ended && $0.activityState != .dismissed }
    guard let next else {
      for a in running { await a.end(nil, dismissalPolicy: .immediate) }
      return
    }
    let startsAt = Date(timeIntervalSince1970: next.startsAt / 1000)
    let state = PartyAttributes.ContentState(title: next.title, startsAt: startsAt, covered: next.covered, total: next.total)
    let content = ActivityContent(state: state, staleDate: startsAt)
    var kept = false
    for a in running {
      if a.attributes.partyId == next.partyId, !kept, a.activityState == .active || a.activityState == .stale {
        kept = true
        if a.content.state != state { await a.update(content) }
      } else {
        // Another party, or one still waiting to show: end it and ask again with fresh details.
        await a.end(nil, dismissalPolicy: .immediate)
      }
    }
    if kept { return }
    let attributes = PartyAttributes(partyId: next.partyId)
    let showAt = Date(timeIntervalSince1970: next.showAt / 1000)
    if showAt <= Date() {
      _ = try? Activity.request(attributes: attributes, content: content, pushType: nil)
    } else if #available(iOS 26.0, *) {
      // Newer iPhones can show it on time by themselves. Older ones show it when the app opens that day.
      let alert = AlertConfiguration(title: "\(next.title)", body: "Your party is today.", sound: .default)
      _ = try? Activity.request(attributes: attributes, content: content, pushType: nil, style: .standard, alertConfiguration: alert, start: showAt)
    }
  }
}
