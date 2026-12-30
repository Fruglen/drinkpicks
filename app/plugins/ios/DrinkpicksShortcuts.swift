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
      intent: DrinkpicksAddIntent(),
      phrases: ["Add a bottle in \(.applicationName)", "Add a bottle to \(.applicationName)"],
      shortTitle: "Add a bottle",
      systemImageName: "plus.circle"
    )
    AppShortcut(
      intent: DrinkpicksRestockIntent(),
      phrases: ["Show my restock list in \(.applicationName)", "What's running low in \(.applicationName)"],
      shortTitle: "Restock list",
      systemImageName: "bag"
    )
  }
}
