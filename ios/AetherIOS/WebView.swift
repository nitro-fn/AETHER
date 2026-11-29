import SwiftUI
import WebKit

final class WebViewRegistry {
    static let shared = WebViewRegistry()

    private final class WeakWebView {
        weak var value: WKWebView?
        init(_ value: WKWebView) { self.value = value }
    }

    private var views: [String: WeakWebView] = [:]

    func register(_ webView: WKWebView, for tabID: String) {
        views[tabID] = WeakWebView(webView)
    }

    func unregister(_ tabID: String) {
        views[tabID] = nil
    }

    func goBack(_ tabID: String) {
        views[tabID]?.value?.goBack()
    }

    func goForward(_ tabID: String) {
        views[tabID]?.value?.goForward()
    }

    func reload(_ tabID: String) {
        views[tabID]?.value?.reload()
    }

    func stopLoading(_ tabID: String) {
        views[tabID]?.value?.stopLoading()
    }
}

struct WebView: UIViewRepresentable {
    let tabID: String
    let url: URL
    let isPrivate: Bool
    let onNavigate: (String) -> Void
    let onNewTab: (Bool) -> Void
    let onTitleChange: (String, String) -> Void
    let onURLChange: (String) -> Void

    func makeCoordinator() -> WebViewCoordinator {
        WebViewCoordinator(self)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = isPrivate ? WKWebsiteDataStore.nonPersistent() : .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []

        let controller = configuration.userContentController
        controller.add(context.coordinator, name: "aether")
        controller.addUserScript(Self.bridgeScript())

        Self.installShieldRules(in: configuration)

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsLinkPreview = true
        webView.backgroundColor = UIColor(white: isPrivate ? 0.045 : 0.055, alpha: 1)
        webView.scrollView.backgroundColor = webView.backgroundColor

        context.coordinator.webView = webView
        WebViewRegistry.shared.register(webView, for: tabID)
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.parent = self
        if webView.url?.absoluteString != url.absoluteString {
            webView.load(URLRequest(url: url))
        }
    }

    static func dismantleUIView(_ webView: WKWebView, coordinator: WebViewCoordinator) {
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "aether")
        WebViewRegistry.shared.unregister(coordinator.parent.tabID)
    }

    private static func bridgeScript() -> WKUserScript {
        let source = """
        (function () {
          if (window.aether) return;

          var send = function (type, payload) {
            try {
              window.webkit.messageHandlers.aether.postMessage({ type: type, payload: payload || {} });
            } catch (e) {}
          };

          var resolve = function (value) { return Promise.resolve(value); };

          window.aether = {
            tabs: {
              list: function () { return resolve({ tabs: [], activeTabId: null, groups: [] }); },
              onUpdated: function () { return function () {}; },
              create: function (opts) {
                send('new-tab', { private: !!(opts && (opts.isPrivate || opts.private)) });
                return resolve(null);
              },
              navigate: function (id, url) {
                send('navigate', { url: String(url || '') });
                return resolve(null);
              },
              switch: function () { return resolve(null); },
              close: function () { return resolve(null); },
              goBack: function () { send('back', {}); return resolve(null); },
              goForward: function () { send('forward', {}); return resolve(null); },
              reload: function () { send('reload', {}); return resolve(null); },
              stop: function () { send('stop', {}); return resolve(null); },
              showContextMenu: function () { return resolve(null); },
              toggleGroupCollapse: function () { return resolve(null); },
              capturePreview: function () { return resolve(null); }
            },
            window: {
              getState: function () { return resolve({ isMaximized: false, isFullScreen: false }); },
              onStateChange: function () { return function () {}; },
              setLayoutBounds: function () { return resolve(null); },
              toggleFullscreen: function () { return resolve(null); },
              minimize: function () { return resolve(null); },
              maximize: function () { return resolve(null); },
              close: function () { return resolve(null); },
              openPrivateWindow: function () { send('new-tab', { private: true }); return resolve({ active: true }); }
            },
            incognito: {
              state: function () { return resolve({ active: false, count: 0 }); },
              open: function () { send('new-tab', { private: true }); return resolve({ active: true }); },
              closeAll: function () { return resolve({ active: false, count: 0 }); }
            },
            browser: {
              getSettings: function () { return resolve({ theme: 'dark', verticalTabs: false, sidebarOpen: false, performanceMode: false }); },
              updateSettings: function (patch) { return resolve(patch || {}); },
              getBookmarks: function () { return resolve([]); },
              getHistory: function () { return resolve([]); },
              getDownloads: function () { return resolve([]); },
              getReadingList: function () { return resolve([]); },
              getSavedSites: function () { return resolve([]); },
              getExtensions: function () { return resolve([]); },
              getPasswords: function () { return resolve([]); },
              onShortcut: function () { return function () {}; },
              onDownloadUpdated: function () { return function () {}; },
              clearHistory: function () { return resolve([]); },
              clearCache: function () { return resolve(true); },
              addBookmark: function (item) { return resolve([item]); },
              removeBookmark: function () { return resolve([]); },
              removeReadingList: function () { return resolve([]); },
              removeSavedSite: function () { return resolve([]); },
              savePassword: function (item) { return resolve([item]); },
              deletePassword: function () { return resolve([]); },
              downloadAction: function () { return resolve(null); },
              loadExtension: function () { return resolve([]); },
              removeExtension: function () { return resolve([]); }
            },
            adblock: {
              getState: function () { return resolve({ enabled: true, level: 'balanced' }); },
              onUpdate: function () { return function () {}; }
            },
            miniPlayer: {
              state: function () { return resolve({ open: false, pinned: false, sourceUrl: '', videoId: '' }); },
              onStateChange: function () { return function () {}; },
              open: function () { return resolve(null); },
              close: function () { return resolve(null); }
            },
            transparency: {
              getCapabilities: function () { return resolve({ supported: false, modes: [] }); },
              setMode: function () { return resolve({ supported: false }); }
            },
            performance: {
              status: function () { return resolve({ enabled: false, switches: [] }); },
              optimize: function () { return resolve({ status: { enabled: true, switches: [] } }); },
              restore: function () { return resolve({ status: { enabled: false, switches: [] } }); }
            },
            defaultBrowser: {
              status: function () { return resolve({ isDefault: false, http: null, https: null, html: null }); },
              set: function () { return resolve({ openedSettings: true }); },
              openSettings: function () { return resolve(true); }
            },
            ai: {
              getConversations: function () { return resolve([]); },
              getConfig: function () { return resolve({ provider: 'auto', model: '', hasKey: false }); },
              setConfig: function (cfg) { return resolve(cfg); },
              sendMessage: function () { return resolve({ content: 'WebKit bridge active.' }); },
              saveConversation: function (conversation) { return resolve(conversation); },
              deleteConversation: function () { return resolve([]); }
            },
            search: {
              config: function () { return resolve({ enabled: false, hasKey: false, apiKeyMasked: '' }); },
              setConfig: function (cfg) { return resolve(cfg); },
              query: function () { return resolve({ results: [] }); }
            }
          };
        })();
        """
        return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: false)
    }

    private static func installShieldRules(in configuration: WKWebViewConfiguration) {
        let rules = """
        [
          {
            "trigger": {
              "url-filter": "^(https?:)?//(doubleclick\\\\.net|googleadservices\\\\.com|googlesyndication\\\\.com|scorecardresearch\\\\.com|quantserve\\\\.com)",
              "load-type": ["third-party"]
            },
            "action": { "type": "block" }
          }
        ]
        """

        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "AetherShieldRules",
            encodedContentRuleList: rules
        ) { list, _ in
            guard let list else { return }
            DispatchQueue.main.async {
                configuration.userContentController.add(list)
            }
        }
    }
}

final class WebViewCoordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var parent: WebView
    weak var webView: WKWebView?

    init(_ parent: WebView) {
        self.parent = parent
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "aether",
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        let payload = body["payload"] as? [String: Any] ?? [:]

        DispatchQueue.main.async {
            switch type {
            case "navigate":
                if let url = payload["url"] as? String {
                    self.parent.onNavigate(url)
                }
            case "new-tab":
                self.parent.onNewTab(payload["private"] as? Bool ?? false)
            case "back":
                WebViewRegistry.shared.goBack(self.parent.tabID)
            case "forward":
                WebViewRegistry.shared.goForward(self.parent.tabID)
            case "reload":
                WebViewRegistry.shared.reload(self.parent.tabID)
            case "stop":
                WebViewRegistry.shared.stopLoading(self.parent.tabID)
            default:
                break
            }
        }
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        let url = webView.url?.absoluteString ?? ""
        if !url.isEmpty {
            parent.onURLChange(url)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let url = webView.url?.absoluteString ?? ""
        let title = webView.title ?? ""
        parent.onURLChange(url)
        parent.onTitleChange(title, url)
    }

    func webView(_ webView: WKWebView, createWebViewWithConfiguration configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            parent.onNavigate(url.absoluteString)
        }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        if ["http", "https", "file", "about", "data", "blob"].contains(url.scheme?.lowercased() ?? "") {
            decisionHandler(.allow)
        } else {
            parent.onNavigate(url.absoluteString)
            decisionHandler(.cancel)
        }
    }
}
