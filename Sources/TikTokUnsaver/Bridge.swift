import Foundation
import WebKit

/// Brücke zwischen WebView und App: Meldungen aus der Seite und
/// "Seite fertig geladen".
@MainActor
final class Bridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    var onEvent: ((String) -> Void)?
    var onFinish: (() -> Void)?

    nonisolated func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        MainActor.assumeIsolated {
            guard let text = message.body as? String else { return }
            onEvent?(text)
        }
    }

    nonisolated func webView(_ webView: WKWebView, didFinish navigation: WKNavigation?) {
        MainActor.assumeIsolated {
            onFinish?()
        }
    }
}
