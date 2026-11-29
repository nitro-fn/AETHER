import Foundation
import Combine

struct AetherTab: Identifiable, Equatable {
    let id: String
    var title: String
    var url: String
    var isPrivate: Bool

    var isNewTab: Bool {
        let value = url.trimmingCharacters(in: .whitespacesAndNewlines)
        return value.isEmpty || value == "aether://newtab"
    }
}

enum AetherSearchEngine: String, CaseIterable, Identifiable {
    case duckduckgo
    case google
    case bing

    var id: String { rawValue }

    var label: String {
        switch self {
        case .duckduckgo: return "DuckDuckGo"
        case .google: return "Google"
        case .bing: return "Bing"
        }
    }

    func url(for query: String) -> URL {
        let encoded = query.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? query
        switch self {
        case .duckduckgo:
            return URL(string: "https://duckduckgo.com/?q=\(encoded)&ia=web")!
        case .google:
            return URL(string: "https://www.google.com/search?q=\(encoded)")!
        case .bing:
            return URL(string: "https://www.bing.com/search?q=\(encoded)")!
        }
    }
}

@MainActor
final class BrowserModel: ObservableObject {
    @Published var tabs: [AetherTab] = []
    @Published var activeTabId: String?
    @Published var addressText: String = ""
    @Published var searchEngine: AetherSearchEngine = .duckduckgo
    @Published var showsTabs: Bool = true

    init() {
        let tab = AetherTab(
            id: UUID().uuidString,
            title: "AETHER",
            url: "aether://newtab",
            isPrivate: false
        )
        tabs = [tab]
        activeTabId = tab.id
    }

    var activeTab: AetherTab? {
        tabs.first { $0.id == activeTabId }
    }

    var activeTabIndex: Int? {
        tabs.firstIndex { $0.id == activeTabId }
    }

    func newTab(isPrivate: Bool? = nil) {
        let privacy = isPrivate ?? activeTab?.isPrivate ?? false
        let tab = AetherTab(
            id: UUID().uuidString,
            title: "AETHER",
            url: "aether://newtab",
            isPrivate: privacy
        )
        tabs.append(tab)
        activeTabId = tab.id
        addressText = ""
    }

    func closeTab(_ id: String) {
        guard tabs.count > 1 else {
            tabs[0] = AetherTab(
                id: tabs[0].id,
                title: "AETHER",
                url: "aether://newtab",
                isPrivate: tabs[0].isPrivate
            )
            activeTabId = tabs[0].id
            addressText = ""
            return
        }

        guard let index = tabs.firstIndex(where: { $0.id == id }) else { return }
        tabs.remove(at: index)

        if activeTabId == id {
            let next = tabs[min(index, tabs.count - 1)]
            activeTabId = next.id
            addressText = next.isNewTab ? "" : next.url
        }
    }

    func selectTab(_ id: String) {
        guard let tab = tabs.first(where: { $0.id == id }) else { return }
        activeTabId = tab.id
        addressText = tab.isNewTab ? "" : tab.url
    }

    func togglePrivateTab() {
        newTab(isPrivate: !(activeTab?.isPrivate ?? false))
    }

    func navigate(_ input: String) {
        guard let index = activeTabIndex else { return }
        let normalized = normalize(input)
        tabs[index].url = normalized
        tabs[index].title = host(for: normalized)
        addressText = normalized
    }

    func updateActiveURL(_ url: String) {
        guard let index = activeTabIndex else { return }
        tabs[index].url = url
        if !tabs[index].isNewTab {
            addressText = url
        }
    }

    func updateTitle(_ title: String, for url: String) {
        guard let index = activeTabIndex else { return }
        if !title.isEmpty {
            tabs[index].title = title
        } else {
            tabs[index].title = host(for: url)
        }
    }

    private func normalize(_ input: String) -> String {
        let trimmed = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty || trimmed == "aether://newtab" {
            return "aether://newtab"
        }

        if let url = URL(string: trimmed), url.scheme != nil {
            return url.absoluteString
        }

        if trimmed.contains(".") && !trimmed.contains(" ") {
            return "https://\(trimmed)"
        }

        return searchEngine.url(for: trimmed).absoluteString
    }

    private func host(for raw: String) -> String {
        guard let url = URL(string: raw), let host = url.host else {
            return raw
        }
        return host.replacingOccurrences(of: "www.", with: "")
    }
}
