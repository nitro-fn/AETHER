import SwiftUI
import UIKit

@MainActor
struct ContentView: View {
    @StateObject private var model = BrowserModel()
    @State private var showsSettings = false

    var body: some View {
        VStack(spacing: 0) {
            toolbar

            if model.showsTabs {
                tabStrip
            }

            ZStack {
                if let tab = model.activeTab {
                    if tab.isNewTab {
                        NewTabView(isPrivate: tab.isPrivate) { value in
                            model.navigate(value)
                        }
                    } else if let url = URL(string: tab.url) {
                        WebView(
                            tabID: tab.id,
                            url: url,
                            isPrivate: tab.isPrivate,
                            onNavigate: { value in
                                model.navigate(value)
                            },
                            onNewTab: { privacy in
                                model.newTab(isPrivate: privacy)
                            },
                            onTitleChange: { title, currentURL in
                                model.updateTitle(title, for: currentURL)
                            },
                            onURLChange: { currentURL in
                                model.updateActiveURL(currentURL)
                            }
                        )
                        .id(tab.id)
                    } else {
                        NewTabView(isPrivate: tab.isPrivate) { value in
                            model.navigate(value)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .background(Color(white: 0.035).ignoresSafeArea())
        .sheet(isPresented: $showsSettings) {
            IOSSettingsView(model: model)
        }
    }

    private var toolbar: some View {
        HStack(spacing: 8) {
            toolbarButton("chevron.left") {
                if let id = model.activeTab?.id {
                    WebViewRegistry.shared.goBack(id)
                }
            }

            toolbarButton("chevron.right") {
                if let id = model.activeTab?.id {
                    WebViewRegistry.shared.goForward(id)
                }
            }

            toolbarButton("arrow.clockwise") {
                if let id = model.activeTab?.id {
                    WebViewRegistry.shared.reload(id)
                }
            }

            HStack(spacing: 6) {
                Image(systemName: "lock.shield")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(.secondary)

                TextField("Search or enter address", text: Binding(
                    get: { model.addressText },
                    set: { model.addressText = $0 }
                ))
                .textFieldStyle(.plain)
                .textInputAutocapitalization(.never)
                .disableAutocorrection(true)
                .submitLabel(.go)
                .onSubmit {
                    guard !model.addressText.isEmpty else { return }
                    model.navigate(model.addressText)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .background(.ultraThinMaterial, in: Capsule())
            .overlay {
                Capsule().stroke(.white.opacity(0.08), lineWidth: 1)
            }

            toolbarButton("plus") {
                model.newTab()
            }

            toolbarButton(model.activeTab?.isPrivate == true ? "eye.slash.fill" : "eye") {
                model.togglePrivateTab()
            }
            .foregroundStyle(model.activeTab?.isPrivate == true ? Color.white : Color.secondary)

            toolbarButton(model.showsTabs ? "rectangle.on.rectangle.slash" : "rectangle.on.rectangle") {
                model.showsTabs.toggle()
            }

            toolbarButton("gearshape") {
                showsSettings = true
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .background(Color(white: 0.045))
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(.white.opacity(0.07))
                .frame(height: 1)
        }
    }

    private var tabStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(model.tabs) { tab in
                    HStack(spacing: 6) {
                        Button {
                            model.selectTab(tab.id)
                        } label: {
                            HStack(spacing: 6) {
                                Image(systemName: tab.isPrivate ? "eye.slash.fill" : "globe")
                                    .font(.system(size: 10))
                                Text(tab.title)
                                    .font(.system(size: 11, weight: .medium, design: .monospaced))
                                    .lineLimit(1)
                            }
                        }
                        .buttonStyle(.plain)

                        Button {
                            model.closeTab(tab.id)
                        } label: {
                            Image(systemName: "xmark")
                                .font(.system(size: 9, weight: .bold))
                        }
                        .buttonStyle(.plain)
                        .foregroundStyle(.secondary)
                    }
                    .padding(.horizontal, 10)
                    .padding(.vertical, 7)
                    .background(
                        tab.id == model.activeTabId
                        ? Color.white.opacity(0.12)
                        : Color.white.opacity(0.045),
                        in: Capsule()
                    )
                    .overlay {
                        Capsule().stroke(.white.opacity(0.07), lineWidth: 1)
                    }
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
        }
        .frame(height: 44)
        .background(Color(white: 0.04))
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(.white.opacity(0.05))
                .frame(height: 1)
        }
    }

    private func toolbarButton(_ symbol: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 14, weight: .semibold))
                .frame(width: 28, height: 28)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(.secondary)
    }
}

@MainActor
struct IOSSettingsView: View {
    @ObservedObject var model: BrowserModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Engine") {
                    Picker("Search", selection: $model.searchEngine) {
                        ForEach(AetherSearchEngine.allCases) { engine in
                            Text(engine.label).tag(engine)
                        }
                    }

                    Toggle("Show tab strip", isOn: $model.showsTabs)
                }

                Section("Privacy") {
                    Text("Private tabs use a non-persistent WebKit data store. Cookies and local storage disappear when the tab closes.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                Section("Default Browser") {
                    Text("iOS routes default browser selection through system Settings. Aether opens the correct panel; iOS performs the signed change.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)

                    Button("Open iOS Settings") {
                        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
                        UIApplication.shared.open(url)
                    }
                }

                Section("Build") {
                    Text("WebKit browser target. Electron, WebContentsView, native window opacity, and registry-based default-browser logic are Windows-only components.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("AETHER")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }
}
