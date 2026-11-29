import SwiftUI

@MainActor
struct NewTabView: View {
    @State private var query = ""
    let isPrivate: Bool
    let onNavigate: (String) -> Void

    private let quickLinks: [(String, String, String)] = [
        ("Wikipedia", "https://www.wikipedia.org", "book.pages"),
        ("GitHub", "https://github.com", "chevron.left.forwardslash.chevron.right"),
        ("YouTube", "https://www.youtube.com", "play.rectangle"),
        ("DuckDuckGo", "https://duckduckgo.com", "magnifyingglass")
    ]

    var body: some View {
        ZStack {
            LinearGradient(
                colors: isPrivate
                    ? [Color(white: 0.045), Color(white: 0.08)]
                    : [Color(white: 0.055), Color(white: 0.10), Color(white: 0.04)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            VStack(spacing: 28) {
                Spacer(minLength: 40)

                VStack(spacing: 8) {
                    Text("AETHER")
                        .font(.system(size: 46, weight: .semibold, design: .monospaced))
                        .tracking(8)
                        .foregroundStyle(.primary)

                    Text("CHROMIUM // PRIVATE WEBKIT BUILD")
                        .font(.system(size: 11, weight: .medium, design: .monospaced))
                        .tracking(2)
                        .foregroundStyle(.secondary)
                }

                if isPrivate {
                    Label("PRIVATE SESSION", systemImage: "eye.slash.fill")
                        .font(.system(size: 11, weight: .semibold, design: .monospaced))
                        .tracking(2)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 7)
                        .background(.ultraThinMaterial, in: Capsule())
                }

                HStack {
                    Image(systemName: "magnifyingglass")
                        .foregroundStyle(.secondary)
                    TextField("Search or enter address", text: $query)
                        .textFieldStyle(.plain)
                        .textInputAutocapitalization(.never)
                        .disableAutocorrection(true)
                        .submitLabel(.go)
                        .onSubmit {
                            guard !query.isEmpty else { return }
                            onNavigate(query)
                            query = ""
                        }
                }
                .padding(14)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14))
                .overlay {
                    RoundedRectangle(cornerRadius: 14)
                        .stroke(.white.opacity(0.10), lineWidth: 1)
                }
                .padding(.horizontal, 28)

                LazyVGrid(
                    columns: [GridItem(.flexible()), GridItem(.flexible())],
                    spacing: 14
                ) {
                    ForEach(quickLinks, id: \.0) { title, url, symbol in
                        Button {
                            onNavigate(url)
                        } label: {
                            VStack(spacing: 10) {
                                Image(systemName: symbol)
                                    .font(.system(size: 20))
                                Text(title)
                                    .font(.system(size: 12, weight: .medium, design: .monospaced))
                            }
                            .frame(maxWidth: .infinity, minHeight: 88)
                            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
                            .overlay {
                                RoundedRectangle(cornerRadius: 16)
                                    .stroke(.white.opacity(0.08), lineWidth: 1)
                            }
                        }
                        .buttonStyle(.plain)
                        .foregroundStyle(.primary)
                    }
                }
                .padding(.horizontal, 28)

                Spacer()
            }
        }
    }
}
