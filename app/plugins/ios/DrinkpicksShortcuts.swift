// Siri and Shortcuts (round 3, item 27). Each shortcut opens a Drinkpicks screen through its
// drinkpicks:// link, so it works the same from Siri, Spotlight, the Action button and the
// Shortcuts app. Nothing here reads or sends data. Written by plugins/with-siri-shortcuts.js.
import AppIntents
import Foundation

@available(iOS 18.0, *)
private func drinkpicksLink(_ path: String) -> OpenURLIntent {
  OpenURLIntent(URL(string: "drinkpicks://\(path)")!)
}

@available(iOS 18.0, *)
struct DrinkpicksScanIntent: AppIntent {
  static let title: LocalizedStringResource = "Scan a bottle"
  static let description = IntentDescription("Opens the Drinkpicks scanner.")
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: drinkpicksLink("scan"))
  }
}

@available(iOS 18.0, *)
struct DrinkpicksBarIntent: AppIntent {
  static let title: LocalizedStringResource = "Open my bar"
  static let description = IntentDescription("Shows the bottles in your Drinkpicks bar.")
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: drinkpicksLink("bar"))
  }
}

@available(iOS 18.0, *)
struct DrinkpicksAddIntent: AppIntent {
  static let title: LocalizedStringResource = "Add a bottle"
  static let description = IntentDescription("Opens Add a bottle in Drinkpicks.")
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: drinkpicksLink("add-bottle"))
  }
}

/// "Add a bottle to Drinkpicks": Siri asks which bottle, then the app opens with it filled in to check.
@available(iOS 18.0, *)
struct DrinkpicksVoiceAddIntent: AppIntent {
  static let title: LocalizedStringResource = "Add a bottle by voice"
  static let description = IntentDescription("Say a bottle's name. Drinkpicks opens with it filled in, ready to add.")

  @Parameter(title: "Bottle", requestValueDialog: "Which bottle?")
  var bottle: String

  static var parameterSummary: some ParameterSummary { Summary("Add \(\.$bottle) to my bar") }

  func perform() async throws -> some IntentResult & OpensIntent {
    var link = URLComponents()
    link.scheme = "drinkpicks"
    link.host = "add-bottle"
    link.queryItems = [URLQueryItem(name: "voice", value: String(bottle.prefix(80)))]
    return .result(opensIntent: OpenURLIntent(link.url ?? URL(string: "drinkpicks://add-bottle")!))
  }
}

@available(iOS 18.0, *)
struct DrinkpicksRestockIntent: AppIntent {
  static let title: LocalizedStringResource = "Show my restock list"
  static let description = IntentDescription("Shows the bottles running low in Drinkpicks.")
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: drinkpicksLink("restock"))
  }
}

@available(iOS 18.0, *)
struct DrinkpicksShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: DrinkpicksScanIntent(),
      phrases: ["Scan a bottle in \(.applicationName)", "Scan a bottle with \(.applicationName)"],
      shortTitle: "Scan a bottle",
      systemImageName: "barcode.viewfinder"
    )
    AppShortcut(
      intent: DrinkpicksBarIntent(),
      phrases: ["Open my bar in \(.applicationName)", "Show my \(.applicationName) bar"],
      shortTitle: "My bar",
      systemImageName: "wineglass"
    )
    AppShortcut(
      intent: DrinkpicksVoiceAddIntent(),
      phrases: ["Add a bottle in \(.applicationName)", "Add a bottle to \(.applicationName)", "Add a bottle by voice in \(.applicationName)"],
      shortTitle: "Add by voice",
      systemImageName: "mic"
    )
    AppShortcut(
      intent: DrinkpicksRestockIntent(),
      phrases: ["Show my restock list in \(.applicationName)", "What's running low in \(.applicationName)"],
      shortTitle: "Restock list",
      systemImageName: "bag"
    )
  }
}
