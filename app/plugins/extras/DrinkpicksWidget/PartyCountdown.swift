// Party-day countdown on the lock screen and in the Dynamic Island.
import ActivityKit
import SwiftUI
import WidgetKit

private struct Clock: View {
  let state: PartyAttributes.ContentState
  let stale: Bool
  var body: some View {
    if stale || state.startsAt <= Date() {
      Text("Party time")
    } else {
      // Counts down by itself; the app does not have to be open.
      Text(timerInterval: Date()...state.startsAt, countsDown: true).monospacedDigit()
    }
  }
}

private func drinksText(_ s: PartyAttributes.ContentState) -> String {
  s.total == 0 ? "Starts \(s.startsAt.formatted(date: .omitted, time: .shortened))" : "\(s.covered) of \(s.total) drinks covered"
}

struct PartyCountdown: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PartyAttributes.self) { context in
      HStack(spacing: 14) {
        Image(systemName: "wineglass.fill").font(.title2).foregroundStyle(Color.brass)
        VStack(alignment: .leading, spacing: 2) {
          Text(context.state.title).font(.system(.headline, design: .serif)).foregroundStyle(Color.cream).lineLimit(1)
          Text(drinksText(context.state)).font(.caption).foregroundStyle(Color.mist)
        }
        Spacer(minLength: 8)
        Clock(state: context.state, stale: context.isStale)
          .font(.title2.weight(.semibold)).foregroundStyle(Color.champagne)
          .multilineTextAlignment(.trailing).frame(maxWidth: 120, alignment: .trailing)
      }
      .padding(16)
      .activityBackgroundTint(Color.ink)
      .activitySystemActionForegroundColor(Color.cream)
      .widgetURL(URL(string: "drinkpicks://party/\(context.attributes.partyId)"))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Image(systemName: "wineglass.fill").font(.title2).foregroundStyle(Color.brass)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Clock(state: context.state, stale: context.isStale).font(.title3.weight(.semibold)).foregroundStyle(Color.champagne)
            .multilineTextAlignment(.trailing).frame(maxWidth: 100, alignment: .trailing)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.title).font(.headline).lineLimit(1)
            Text(drinksText(context.state)).font(.caption).foregroundStyle(.secondary)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      } compactLeading: {
        Image(systemName: "wineglass.fill").foregroundStyle(Color.brass)
      } compactTrailing: {
        Clock(state: context.state, stale: context.isStale).font(.caption2).frame(maxWidth: 56).foregroundStyle(Color.champagne)
      } minimal: {
        Image(systemName: "wineglass.fill").foregroundStyle(Color.brass)
      }
      .widgetURL(URL(string: "drinkpicks://party/\(context.attributes.partyId)"))
    }
  }
}
