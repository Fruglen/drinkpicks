// Drinkpicks in Messages: the host sends a party's drink list to a group chat, and people tap
// "I'll bring it". Claiming never involves money, prices or stores.
import Messages
import SwiftUI
import UIKit

@objc(MessagesViewController)
final class MessagesViewController: MSMessagesAppViewController {
  private var host: UIHostingController<AnyView>?

  override func willBecomeActive(with conversation: MSConversation) {
    super.willBecomeActive(with: conversation)
    render(conversation)
  }
  override func didSelect(_ message: MSMessage, conversation: MSConversation) { render(conversation) }
  override func didReceive(_ message: MSMessage, conversation: MSConversation) { render(conversation) }

  private func render(_ conversation: MSConversation) {
    let state = SharedState.load()
    let view: AnyView
    if !state.ok {
      view = AnyView(Notice(title: "Open Drinkpicks first", text: "Confirm you are 21 or older in the app. Then come back here.", button: "Open Drinkpicks") { [weak self] in self?.openApp() })
    } else if let message = conversation.selectedMessage, let sent = ChatCard(url: message.url) {
      let isHost = state.parties.contains { $0.id == sent.p && $0.mine }
      let card = ChatStore.reconcile(sent, isHost: isHost)
      view = AnyView(CardView(card: card, myKey: ChatStore.myKey, isHost: isHost) { [weak self] item in self?.toggle(item, on: card, isHost: isHost, name: state.me, message: message) })
    } else {
      let parties = state.parties.filter { $0.mine && !$0.items.isEmpty && $0.date > Date().addingTimeInterval(-3 * 3600) }
      if parties.isEmpty {
        view = AnyView(Notice(title: "No drink lists yet", text: "Plan a party in Drinkpicks and add drinks. Then send the list to this chat.", button: "Open Drinkpicks") { [weak self] in self?.openApp() })
      } else {
        view = AnyView(PickParty(parties: parties) { [weak self] party in self?.start(party) })
      }
    }
    show(view)
  }

  private func show(_ view: AnyView) {
    if let host {
      host.rootView = view
      return
    }
    let next = UIHostingController(rootView: view)
    next.view.backgroundColor = UIColor(Color.ink)
    addChild(next)
    next.view.translatesAutoresizingMaskIntoConstraints = false
    self.view.addSubview(next.view)
    NSLayoutConstraint.activate([
      next.view.topAnchor.constraint(equalTo: self.view.topAnchor), next.view.bottomAnchor.constraint(equalTo: self.view.bottomAnchor),
      next.view.leadingAnchor.constraint(equalTo: self.view.leadingAnchor), next.view.trailingAnchor.constraint(equalTo: self.view.trailingAnchor),
    ])
    next.didMove(toParent: self)
    host = next
  }

  private func openApp() {
    extensionContext?.open(URL(string: "drinkpicks://parties")!)
  }

  /// Puts the card in the message box. The person still taps Send.
  private func start(_ party: SharedParty) {
    let card = ChatStore.reconcile(ChatCard(party: party), isHost: true)
    guard let message = Self.message(card, session: MSSession()) else { return }
    activeConversation?.insert(message)
    dismiss()
  }

  private func toggle(_ item: ChatItem, on card: ChatCard, isHost: Bool, name: String, message: MSMessage) {
    var next = card
    guard let at = next.s.firstIndex(where: { $0.i == item.i }), !next.s[at].c else { return }
    let mine = next.s[at].k == ChatStore.myKey
    guard mine || next.s[at].b == nil else { return }
    next.s[at].b = mine ? nil : (name.isEmpty ? "A guest" : String(name.prefix(24)))
    next.s[at].k = mine ? nil : ChatStore.myKey
    next.s[at].t = Date().timeIntervalSince1970 * 1000
    guard let answer = Self.message(next, session: message.session ?? MSSession()) else { return }
    answer.summaryText = mine ? "Can't bring \(item.n) after all" : "Bringing \(item.n)"
    // Saved in didStartSending, so an answer that was never sent does not look like a claim.
    activeConversation?.insert(answer)
    dismiss()
  }

  override func didStartSending(_ message: MSMessage, conversation: MSConversation) {
    guard let sent = ChatCard(url: message.url) else { return }
    let state = SharedState.load()
    _ = ChatStore.reconcile(sent, isHost: state.parties.contains { $0.id == sent.p && $0.mine })
  }

  private static func message(_ card: ChatCard, session: MSSession) -> MSMessage? {
    guard let url = card.url else { return nil }
    let layout = MSMessageTemplateLayout()
    layout.image = picture(card.h)
    // iOS hides the picture from people who don't know the sender yet, so the name is in the text too.
    layout.caption = "\(card.h): \(card.covered) of \(card.s.count) drinks covered"
    layout.subcaption = card.date.formatted(date: .abbreviated, time: .shortened)
    layout.trailingSubcaption = "Tap to bring one"
    let message = MSMessage(session: session)
    message.layout = layout
    message.url = url
    message.summaryText = "Drinks for \(card.h)"
    message.accessibilityLabel = "Drinks for \(card.h). \(card.covered) of \(card.s.count) covered."
    return message
  }

  private static func picture(_ title: String) -> UIImage {
    let size = CGSize(width: 300, height: 150)
    return UIGraphicsImageRenderer(size: size).image { context in
      UIColor(Color.ink).setFill()
      context.fill(CGRect(origin: .zero, size: size))
      let glass = UIImage(systemName: "wineglass.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 34))?.withTintColor(UIColor(Color.brass), renderingMode: .alwaysOriginal)
      if let glass { glass.draw(at: CGPoint(x: (size.width - glass.size.width) / 2, y: 26)) }
      let style = NSMutableParagraphStyle()
      style.alignment = .center
      style.lineBreakMode = .byTruncatingTail
      let font = UIFont(descriptor: UIFontDescriptor.preferredFontDescriptor(withTextStyle: .title2).withDesign(.serif) ?? .preferredFontDescriptor(withTextStyle: .title2), size: 24)
      (title as NSString).draw(in: CGRect(x: 16, y: 86, width: size.width - 32, height: 34), withAttributes: [.font: font, .foregroundColor: UIColor(Color.cream), .paragraphStyle: style])
    }
  }
}

private struct Notice: View {
  let title: String
  let text: String
  let button: String
  let action: () -> Void
  var body: some View {
    VStack(spacing: 10) {
      Text(title).font(.system(.title3, design: .serif)).foregroundStyle(Color.cream)
      Text(text).font(.subheadline).foregroundStyle(Color.mist).multilineTextAlignment(.center)
      Button(button, action: action).buttonStyle(.borderedProminent).tint(.emerald).foregroundStyle(Color.ink)
    }
    .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.ink)
  }
}

private struct PickParty: View {
  let parties: [SharedParty]
  let pick: (SharedParty) -> Void
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 10) {
        Text("Send a drink list").font(.system(.title3, design: .serif)).foregroundStyle(Color.cream)
        ForEach(parties, id: \.id) { party in
          Button { pick(party) } label: {
            VStack(alignment: .leading, spacing: 2) {
              Text(party.title).font(.headline).foregroundStyle(Color.cream).lineLimit(1)
              Text("\(party.date.formatted(date: .abbreviated, time: .shortened)) · \(party.items.count) \(party.items.count == 1 ? "drink" : "drinks")").font(.subheadline).foregroundStyle(Color.mist)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color.raised, in: RoundedRectangle(cornerRadius: 14))
          }
        }
      }
      .padding(16)
    }
    .background(Color.ink)
  }
}

private struct CardView: View {
  let card: ChatCard
  let myKey: String
  let isHost: Bool
  let tap: (ChatItem) -> Void
  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 10) {
        Text(card.h).font(.system(.title2, design: .serif)).foregroundStyle(Color.cream)
        Text("\(card.covered) of \(card.s.count) drinks covered").font(.subheadline).foregroundStyle(Color.mist)
        ForEach(card.s) { item in row(item) }
        if isHost { Text("Answers show on the party in Drinkpicks next time you open it.").font(.caption).foregroundStyle(Color.mist) }
        Text("Drinkpicks does not sell drinks or alcohol. For adults 21+.").font(.caption).foregroundStyle(Color.mist)
      }
      .padding(16)
    }
    .background(Color.ink)
  }

  private func row(_ item: ChatItem) -> some View {
    let mine = item.k == myKey
    return HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(item.q > 1 ? "\(item.n) × \(item.q)" : item.n).font(.headline).foregroundStyle(Color.cream)
        if mine { Text("You bring this").font(.subheadline).foregroundStyle(Color.champagne) }
        else if let by = item.b { Text("\(by) brings this").font(.subheadline).foregroundStyle(Color.mist) }
        else if item.c { Text("Covered").font(.subheadline).foregroundStyle(Color.mist) }
      }
      Spacer(minLength: 8)
      if mine {
        Button("Give back") { tap(item) }.buttonStyle(.bordered).tint(.champagne).accessibilityLabel("Give back \(item.n)")
      } else if !item.taken {
        Button("I'll bring it") { tap(item) }.buttonStyle(.borderedProminent).tint(.emerald).foregroundStyle(Color.ink).accessibilityLabel("I'll bring \(item.n)")
      }
    }
    .padding(14).background(Color.raised, in: RoundedRectangle(cornerRadius: 14))
  }
}
