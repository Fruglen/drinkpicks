// Home screen and lock screen widget: bottles running low and the next party.
import SwiftUI
import WidgetKit

struct BarEntry: TimelineEntry {
  let date: Date
  let state: SharedState
  /// The next party that has not been over for three hours.
  var party: SharedParty? {
    state.parties.filter { $0.date.addingTimeInterval(3 * 3600) > date }.min { $0.at < $1.at }
  }
}

struct BarProvider: TimelineProvider {
  static let sample = SharedState(
    ok: true, me: "", bottles: 12, lowCount: 2, low: ["Tito's Vodka", "Campari"],
    parties: [SharedParty(id: "sample", title: "Game night", at: Date().addingTimeInterval(3 * 86400).timeIntervalSince1970 * 1000, mine: true, items: [])])

  func placeholder(in context: Context) -> BarEntry { BarEntry(date: Date(), state: Self.sample) }

  func getSnapshot(in context: Context, completion: @escaping (BarEntry) -> Void) {
    let state = SharedState.load()
    completion(BarEntry(date: Date(), state: context.isPreview && !state.ok ? Self.sample : state))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<BarEntry>) -> Void) {
    let state = SharedState.load()
    let now = Date()
    let calendar = Calendar.current
    // "In 3 days" changes at midnight, and the party line changes when a party starts and ends.
    var dates: Set<Date> = [now]
    for day in 1...7 {
      if let d = calendar.date(byAdding: .day, value: day, to: calendar.startOfDay(for: now)) { dates.insert(d) }
    }
    for p in state.parties {
      for d in [p.date, p.date.addingTimeInterval(3 * 3600)] where d > now { dates.insert(d) }
    }
    completion(Timeline(entries: dates.sorted().prefix(20).map { BarEntry(date: $0, state: state) }, policy: .atEnd))
  }
}

func whenText(_ party: Date, from now: Date) -> String {
  if party <= now { return "Party time" }
  let calendar = Calendar.current
  let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: now), to: calendar.startOfDay(for: party)).day ?? 0
  let time = party.formatted(date: .omitted, time: .shortened)
  if days == 0 { return "Today, \(time)" }
  if days == 1 { return "Tomorrow, \(time)" }
  return "In \(days) days"
}

func lowText(_ n: Int) -> String { n == 0 ? "Bar is stocked" : n == 1 ? "1 bottle low" : "\(n) bottles low" }

struct BarWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: BarEntry

  private var link: URL {
    if family == .systemSmall || family == .systemMedium {
      return URL(string: entry.state.lowCount > 0 ? "drinkpicks://restock" : "drinkpicks://bar")!
    }
    return URL(string: "drinkpicks://bar")!
  }

  var body: some View {
    content
      .widgetURL(link)
      .containerBackground(for: .widget) { Color.ink }
  }

  @ViewBuilder private var content: some View {
    if !entry.state.ok {
      VStack(spacing: 6) {
        Image(systemName: "wineglass").foregroundStyle(Color.brass)
        Text("Open Drinkpicks to set up your bar").font(.caption).multilineTextAlignment(.center).foregroundStyle(Color.cream)
      }
    } else {
      switch family {
      case .accessoryInline:
        Label(lowText(entry.state.lowCount), systemImage: "wineglass")
      case .accessoryCircular:
        VStack(spacing: 0) {
          Image(systemName: "wineglass").font(.caption)
          Text("\(entry.state.lowCount)").font(.title2.bold())
          Text("low").font(.caption2)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lowText(entry.state.lowCount))
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Label(lowText(entry.state.lowCount), systemImage: "wineglass").font(.headline)
          if let p = entry.party {
            Text(p.title).lineLimit(1)
            Text(whenText(p.date, from: entry.date)).foregroundStyle(.secondary)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      case .systemMedium:
        HStack(alignment: .top, spacing: 14) {
          lowBlock(names: 3)
          Rectangle().fill(Color.raised).frame(width: 1)
          partyBlock
        }
      default:
        VStack(alignment: .leading, spacing: 8) {
          lowBlock(names: 1)
          Spacer(minLength: 0)
          partyBlock
        }
      }
    }
  }

  private func lowBlock(names: Int) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Label("My Bar", systemImage: "wineglass").font(.caption2.weight(.semibold)).foregroundStyle(Color.brass)
      Text(lowText(entry.state.lowCount)).font(.system(.headline, design: .serif)).foregroundStyle(entry.state.lowCount > 0 ? Color.wineRose : Color.cream)
      ForEach(Array(entry.state.low.prefix(names).enumerated()), id: \.offset) { _, name in
        Text(name).font(.caption).foregroundStyle(Color.mist).lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var partyBlock: some View {
    VStack(alignment: .leading, spacing: 3) {
      if family == .systemMedium {
        Label("Next party", systemImage: "calendar").font(.caption2.weight(.semibold)).foregroundStyle(Color.brass)
      }
      if let p = entry.party {
        Text(p.title).font(.caption.weight(.semibold)).foregroundStyle(Color.cream).lineLimit(1)
        Text(whenText(p.date, from: entry.date)).font(.caption).foregroundStyle(Color.champagne)
      } else {
        Text("No party planned").font(.caption).foregroundStyle(Color.mist)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct BarWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "DrinkpicksBar", provider: BarProvider()) { BarWidgetView(entry: $0) }
      .configurationDisplayName("My Bar")
      .description("Bottles running low and your next party.")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
  }
}

@main
struct DrinkpicksWidgets: WidgetBundle {
  var body: some Widget {
    BarWidget()
    PartyCountdown()
  }
}
