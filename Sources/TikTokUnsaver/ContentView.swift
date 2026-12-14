import SwiftUI
import WebKit

@MainActor
final class AppModel: ObservableObject {
    @Published var lines: [String] = []

    let webView: WKWebView
    private let bridge = Bridge()

    init() {
        let config = WKWebViewConfiguration()
        let controller = WKUserContentController()
        controller.addUserScript(
            WKUserScript(
                source: TikToken.script,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
        )
        controller.add(bridge, name: "log")
        config.userContentController = controller
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.preferredContentMode = .desktop

        webView = WKWebView(frame: .zero, configuration: config)
        // Desktop-Seite: dort gibt es den Favoriten-Tab und dieselben Aufrufe
        // wie im Browser-Test. Mobile Ansicht von TikTok hätte ihn nicht.
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            + "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
        webView.load(URLRequest(url: URL(string: "https://www.tiktok.com/")!))

        bridge.onLine = { [weak self] line in
            self?.append(line)
        }
    }

    func append(_ line: String) {
        lines.append(line)
        if lines.count > 300 {
            lines.removeFirst(lines.count - 300)
        }
    }

    func clearLog() {
        lines.removeAll()
    }

    private func evaluate(_ code: String) {
        Task { @MainActor in
            do {
                _ = try await webView.evaluateJavaScript(code)
            } catch {
                append("JS-Fehler: \(error.localizedDescription)")
            }
        }
    }

    func scan() {
        append("→ scan")
        evaluate("tiktokUnsaver.scan()")
    }

    func run() {
        append("→ run(25)")
        evaluate("tiktokUnsaver.run(25)")
    }

    func stop() {
        evaluate("tiktokUnsaver.stop()")
    }

    func debug() {
        evaluate("tiktokUnsaver.debug()")
    }

    func reload() {
        webView.reload()
    }
}

struct ContentView: View {
    @StateObject private var model = AppModel()
    @State private var confirmRun = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Button("Scannen") { model.scan() }
                Button("Saves entfernen") { confirmRun = true }
                    .tint(.red)
                Button("Stop") { model.stop() }
                Spacer()
                Button("Reload") { model.reload() }
                Button("Debug") { model.debug() }
            }
            .font(.footnote)
            .buttonStyle(.bordered)
            .padding(.horizontal, 8)
            .padding(.vertical, 6)

            WebViewHost(webView: model.webView)

            VStack(spacing: 0) {
                HStack {
                    Text("Log").font(.caption).bold()
                    Spacer()
                    Button("leeren") { model.clearLog() }.font(.caption)
                }
                .padding(.horizontal, 8)

                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 1) {
                        ForEach(model.lines.indices, id: \.self) { i in
                            Text(model.lines[i])
                                .font(.system(size: 10, design: .monospaced))
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .padding(.horizontal, 8)
                    .padding(.bottom, 6)
                }
            }
            .frame(height: 150)
            .background(Color(white: 0.5).opacity(0.08))

            Text("Nach dem Login: im WebView dein Profil → Favoriten öffnen, dann Scannen.")
                .font(.caption2)
                .foregroundStyle(.secondary)
                .padding(.vertical, 4)
        }
        .alert("Bis zu 25 Saves wirklich entfernen?", isPresented: $confirmRun) {
            Button("Abbrechen", role: .cancel) {}
            Button("Entfernen", role: .destructive) { model.run() }
        } message: {
            Text("Das ist endgültig. Die App muss im Vordergrund bleiben.")
        }
    }
}

struct WebViewHost: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
