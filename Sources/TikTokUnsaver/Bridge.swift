import Foundation
import WebKit

/// Nimmt Nachrichten aus der Seite entgegen (unser Skript schreibt ins Log).
@MainActor
final class Bridge: NSObject, WKScriptMessageHandler {
    var onLine: ((String) -> Void)?

    nonisolated func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        // WebKit ruft das auf dem Main-Thread auf.
        MainActor.assumeIsolated {
            guard let text = message.body as? String else { return }
            onLine?(text)
        }
    }
}
