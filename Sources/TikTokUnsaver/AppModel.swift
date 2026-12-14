import SwiftUI
import WebKit

enum Phase: Equatable {
    case connect
    case checking
    case ready
    case running
    case finished
    case problem
}

@MainActor
final class AppModel: ObservableObject {
    @Published var phase: Phase = .connect
    @Published var username: String = ""
    @Published var avatar: String = ""
    @Published var count: Int = 0
    @Published var countComplete: Bool = true
    @Published var counting: Bool = false
    @Published var removed: Int = 0
    @Published var sent: Int = 0
    @Published var rejected: Int = 0
    @Published var target: Int = 25
    @Published var log: [String] = []
    @Published var showLog: Bool = false
    @Published var showBrowser: Bool = false
    @Published var errorTitle: String = ""
    @Published var errorDetail: String = ""
    @Published var showDetail: Bool = false

    let runLimit = 25
    let webView: WKWebView

    private let bridge = Bridge()
    private var loginTask: Task<Void, Never>?
    private var prepareTask: Task<Void, Never>?
    private var loggedIn = false
    private var before = 0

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
        controller.add(bridge, name: "event")
        config.userContentController = controller
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.preferredContentMode = .desktop

        webView = WKWebView(frame: .zero, configuration: config)
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            + "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
        webView.pageZoom = 0.8
        webView.isOpaque = false
        webView.backgroundColor = .black

        bridge.onEvent = { [weak self] raw in
            self?.handle(raw)
        }

        webView.load(URLRequest(url: URL(string: "https://www.tiktok.com/")!))
        watchLogin()
    }

    // MARK: - Login

    func connect() {
        showBrowser = true
        watchLogin()
    }

    private func watchLogin() {
        loginTask?.cancel()
        loginTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                if Task.isCancelled { break }
                self?.checkCookies()
            }
        }
    }

    private func checkCookies() {
        webView.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
            let names = Set(cookies.map { $0.name })
            let session = names.contains("sessionid")
                || names.contains("sid_tt")
                || names.contains("multi_sids")
            Task { @MainActor in self.loginSeen(session) }
        }
    }

    private func loginSeen(_ session: Bool) {
        guard session, !loggedIn else { return }
        loggedIn = true
        loginTask?.cancel()
        showBrowser = false
        phase = .checking
        append("Login erkannt")
        startPrepare()
    }

    // MARK: - Vorbereiten

    private func startPrepare() {
        prepareTask?.cancel()
        prepareTask = Task { [weak self] in
            for _ in 0..<30 {
                if Task.isCancelled { return }
                guard let self else { return }
                if await self.runPrepare() == "ok" {
                    self.scheduleWatchdog()
                    return
                }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
            guard let self else { return }
            self.fail("TikTok ist noch nicht bereit", "Die Seite hat nicht reagiert.")
        }
    }

    private func runPrepare() async -> String? {
        await withCheckedContinuation { continuation in
            let code = "(function(){ if (!globalThis.tiktokUnsaver) return 'wait'; tiktokUnsaver.prepare(); return 'ok'; })()"
            webView.evaluateJavaScript(code) { value, _ in
                continuation.resume(returning: value as? String)
            }
        }
    }

    // Wenn die Seite während des Zählens neu lädt, geht die Antwort verloren.
    // Dann nach 25 Sekunden einmal neu anstoßen.
    private func scheduleWatchdog() {
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 25_000_000_000)
            guard let self else { return }
            if self.phase == .checking {
                self.append("Keine Antwort von TikTok – neuer Versuch")
                self.startPrepare()
            }
        }
    }

    // MARK: - Aktionen

    func scan() {
        counting = true
        count = 0
        countComplete = true
        phase = .checking
        evaluate("void tiktokUnsaver.scan()")
    }

    func startRun() {
        before = count
        removed = 0
        sent = 0
        rejected = 0
        target = runLimit
        phase = .running
        evaluate("void tiktokUnsaver.run(\(runLimit))")
    }

    func stopRun() {
        evaluate("void tiktokUnsaver.stop()")
    }

    func dismiss() {
        phase = .ready
    }

    func logout() {
        loggedIn = false
        username = ""
        avatar = ""
        count = 0
        phase = .connect
        prepareTask?.cancel()
        let store = webView.configuration.websiteDataStore
        store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: Date(timeIntervalSince1970: 0)) {
            Task { @MainActor in
                self.webView.load(URLRequest(url: URL(string: "https://www.tiktok.com/")!))
                self.append("Abgemeldet")
                self.watchLogin()
            }
        }
    }

    func openTikTok() {
        showBrowser = true
    }

    func debug() {
        evaluate("void tiktokUnsaver.debug()")
    }

    private func fail(_ title: String, _ detail: String) {
        errorTitle = title
        errorDetail = detail
        counting = false
        phase = .problem
        append("Fehler: \(title) \(detail)")
    }

    // MARK: - Meldungen aus der Seite

    func handle(_ raw: String) {
        guard let data = raw.data(using: .utf8),
              let object = try? JSONSerialization.jsonObject(with: data),
              let fields = object as? [String: Any],
              let type = fields["type"] as? String
        else {
            append(raw)
            return
        }

        switch type {
        case "ready":
            append("TikTok bereit")
        case "account":
            if let name = fields["uniqueId"] as? String, !name.isEmpty { username = name }
            if let avatar = fields["avatar"] as? String { self.avatar = avatar }
        case "count":
            if let n = fields["count"] as? Int { count = n }
        case "scanDone":
            if let n = fields["count"] as? Int { count = n }
            if let ok = fields["complete"] as? Bool { countComplete = ok }
            counting = false
            phase = .ready
            append("Favoriten: \(count)\(countComplete ? "" : " (unvollständig)")")
        case "warn":
            if let detail = fields["detail"] as? String {
                append("Hinweis: \(detail)")
            }
        case "tab":
            if fields["ok"] as? Bool == true {
                append("Favoriten-Tab geöffnet")
            } else {
                append("Favoriten-Tab nicht gefunden – arbeite über die Schnittstelle")
            }
        case "running":
            if let n = fields["target"] as? Int { target = n }
        case "progress":
            if let n = fields["removed"] as? Int { sent = n }
            if let n = fields["failed"] as? Int { rejected = n }
        case "rejected":
            if let n = fields["removed"] as? Int { sent = n }
            if let n = fields["failed"] as? Int { rejected = n }
            if let detail = fields["detail"] as? String { append("Abgelehnt: " + detail) }
        case "done":
            if let n = fields["sent"] as? Int { sent = n }
            if let n = fields["failed"] as? Int { rejected = n }
            if let n = fields["after"] as? Int {
                count = n
                removed = max(before - n, 0)
            }
            phase = .finished
            append("Fertig: \(removed) entfernt, \(rejected) abgelehnt, \(sent) gesendet")
        case "stopping":
            append("Stop angefordert")
        case "debug":
            append(String(raw.prefix(500)))
        case "error":
            let message = (fields["message"] as? String) ?? "Unbekannter Fehler"
            let detail = (fields["detail"] as? String) ?? ""
            fail(message, detail)
        default:
            append(raw)
        }
    }

    func append(_ line: String) {
        log.append(line)
        if log.count > 400 { log.removeFirst(log.count - 400) }
    }

    private func evaluate(_ code: String) {
        webView.evaluateJavaScript(code) { _, error in
            if let error {
                Task { @MainActor in self.append("JS-Fehler: \(error.localizedDescription)") }
            }
        }
    }
}
