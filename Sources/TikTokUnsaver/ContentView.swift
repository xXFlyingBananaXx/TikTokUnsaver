import SwiftUI
import WebKit

// MARK: - Farben

private let cyan = Color(red: 0.15, green: 0.96, blue: 0.93)
private let red = Color(red: 1.0, green: 0.17, blue: 0.33)
private let ink = Color(red: 0.043, green: 0.043, blue: 0.058)

// MARK: - Wurzel

struct ContentView: View {
    @StateObject private var model = AppModel()
    @State private var confirmRun = false

    var body: some View {
        ZStack {
            Background()

            VStack(spacing: 0) {
                Header(model: model)
                ScrollView {
                    VStack(spacing: 18) {
                        switch model.phase {
                        case .connect:
                            ConnectCard(model: model)
                        case .checking:
                            CheckingCard(model: model)
                        case .ready:
                            ReadyCard(model: model, confirmRun: $confirmRun)
                        case .running:
                            RunningCard(model: model)
                        case .finished:
                            FinishedCard(model: model)
                        case .problem:
                            ProblemCard(model: model)
                        }

                        FinePrint()
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .padding(.bottom, 40)
                }
                .scrollIndicators(.hidden)
            }
        }
        .preferredColorScheme(.dark)
        .fullScreenCover(isPresented: $model.showBrowser) {
            BrowserSheet(model: model)
        }
        .sheet(isPresented: $model.showLog) {
            LogSheet(model: model)
        }
        .alert("Saves wirklich entfernen?", isPresented: $confirmRun) {
            Button("Abbrechen", role: .cancel) {}
            Button("Entfernen", role: .destructive) { model.startRun() }
        } message: {
            Text("Bis zu \(model.runLimit) Saves verschwinden endgültig. Die Videos selbst bleiben.")
        }
    }
}

// MARK: - Hintergrund

private struct Background: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [ink, Color(red: 0.086, green: 0.086, blue: 0.11)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()

            Circle()
                .fill(cyan.opacity(0.35))
                .frame(width: 320, height: 320)
                .blur(radius: 110)
                .offset(x: -140, y: -300)

            Circle()
                .fill(red.opacity(0.25))
                .frame(width: 300, height: 300)
                .blur(radius: 120)
                .offset(x: 160, y: 320)
        }
    }
}

// MARK: - Kopfzeile

private struct Header: View {
    @ObservedObject var model: AppModel

    var body: some View {
        HStack {
            HStack(spacing: 8) {
                Image(systemName: "bookmark.slash.fill")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(cyan)
                Text("Saves-Räumer")
                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
            }

            Spacer()

            Menu {
                Button("Protokoll") { model.showLog = true }
                Button("TikTok öffnen") { model.openTikTok() }
                Button("Debug") { model.debug() }
                if model.phase != .connect {
                    Button("Abmelden", role: .destructive) { model.logout() }
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(.white.opacity(0.75))
                    .frame(width: 34, height: 34)
                    .background(Circle().fill(.white.opacity(0.07)))
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 6)
        .padding(.bottom, 4)
    }
}

// MARK: - Verbinden

private struct ConnectCard: View {
    @ObservedObject var model: AppModel

    var body: some View {
        VStack(spacing: 22) {
            ZStack {
                Circle()
                    .fill(LinearGradient(colors: [cyan.opacity(0.35), red.opacity(0.25)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 92, height: 92)
                Image(systemName: "bookmark.slash.fill")
                    .font(.system(size: 36, weight: .semibold))
                    .foregroundStyle(.white)
            }
            .padding(.top, 8)

            VStack(spacing: 10) {
                Text("Favoriten aufräumen")
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                Text("Nimmt die Videos aus deinen TikTok-Favoriten zurück. Die Videos bleiben – nur dein Speichern verschwindet.")
                    .font(.system(size: 15))
                    .foregroundStyle(.white.opacity(0.62))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 4)
            }

            VStack(spacing: 12) {
                Row(icon: "person.badge.key", text: "Anmeldung auf TikToks eigener Seite")
                Row(icon: "hand.raised", text: "Dein Passwort sieht die App nicht")
                Row(icon: "clock.arrow.circlepath", text: "Langsam, damit TikTok nicht bremst")
            }
            .padding(.vertical, 4)

            Button {
                model.connect()
            } label: {
                Label("Mit TikTok verbinden", systemImage: "arrow.right")
                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 16)
                    .background(RoundedRectangle(cornerRadius: 16).fill(cyan))
                    .foregroundStyle(ink)
            }
            .buttonStyle(.plain)
        }
        .card()
    }
}

private struct Row: View {
    let icon: String
    let text: String

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: icon)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(cyan)
                .frame(width: 22)
            Text(text)
                .font(.system(size: 13))
                .foregroundStyle(.white.opacity(0.55))
            Spacer(minLength: 0)
        }
    }
}

// MARK: - Prüfen

private struct CheckingCard: View {
    @ObservedObject var model: AppModel

    var body: some View {
        VStack(spacing: 20) {
            ProgressView()
                .progressViewStyle(.circular)
                .tint(cyan)
                .scaleEffect(1.3)
                .padding(.top, 10)

            Text(model.counting ? "Zähle deine Saves …" : "Einen Moment …")
                .font(.system(size: 18, weight: .semibold, design: .rounded))
                .foregroundStyle(.white)

            Text("Wir öffnen deine Favoriten und lesen die Liste.")
                .font(.system(size: 14))
                .foregroundStyle(.white.opacity(0.55))
                .multilineTextAlignment(.center)

            if model.count > 0 {
                Text("\(model.count)")
                    .font(.system(size: 40, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
            }
        }
        .frame(maxWidth: .infinity)
        .card()
    }
}

// MARK: - Bereit

private struct ReadyCard: View {
    @ObservedObject var model: AppModel
    @Binding var confirmRun: Bool

    var body: some View {
        VStack(spacing: 22) {
            AccountRow(model: model)

            VStack(spacing: 4) {
                Text("\(model.count)")
                    .font(.system(size: 56, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                Text(model.count == 1 ? "gespeichertes Video" : "gespeicherte Videos")
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(.white.opacity(0.5))
            }

            Text("Endgültig. Die Videos bleiben auf TikTok, nur dein Save verschwindet. Die App arbeitet in Ruhe, \(model.runLimit) Stück pro Durchgang.")
                .font(.system(size: 13))
                .foregroundStyle(.white.opacity(0.5))
                .multilineTextAlignment(.center)

            if !model.countComplete {
                Label("Zählung unvollständig – TikTok hat gebremst. Nochmal zählen, bevor du löschst.", systemImage: "exclamationmark.triangle.fill")
                    .font(.system(size: 12))
                    .foregroundStyle(red)
                    .multilineTextAlignment(.center)
            }

            VStack(spacing: 10) {
                Button {
                    confirmRun = true
                } label: {
                    Label("Saves entfernen", systemImage: "trash")
                        .font(.system(size: 16, weight: .semibold, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(RoundedRectangle(cornerRadius: 16).fill(red))
                        .foregroundStyle(.white)
                }
                .buttonStyle(.plain)
                .disabled(model.count == 0)
                .opacity(model.count == 0 ? 0.4 : 1)

                Button {
                    model.scan()
                } label: {
                    Text("Neu zählen")
                        .font(.system(size: 14, weight: .medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.12)))
                        .foregroundStyle(.white.opacity(0.8))
                }
                .buttonStyle(.plain)
            }
        }
        .card()
    }
}

private struct AccountRow: View {
    @ObservedObject var model: AppModel

    var body: some View {
        HStack(spacing: 12) {
            Group {
                if let url = URL(string: model.avatar), !model.avatar.isEmpty {
                    AsyncImage(url: url) { image in
                        image.resizable().scaledToFill()
                    } placeholder: {
                        avatarPlaceholder
                    }
                } else {
                    avatarPlaceholder
                }
            }
            .frame(width: 44, height: 44)
            .clipShape(Circle())
            .overlay(Circle().stroke(.white.opacity(0.15), lineWidth: 1))

            VStack(alignment: .leading, spacing: 2) {
                Text("@" + (model.username.isEmpty ? "tiktok" : model.username))
                    .font(.system(size: 15, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                Text("verbunden")
                    .font(.system(size: 12))
                    .foregroundStyle(cyan.opacity(0.9))
            }

            Spacer()

            Image(systemName: "checkmark.seal.fill")
                .font(.system(size: 20))
                .foregroundStyle(cyan)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: 16).fill(.white.opacity(0.05)))
    }

    private var avatarPlaceholder: some View {
        ZStack {
            Circle().fill(.white.opacity(0.1))
            Image(systemName: "person.fill")
                .foregroundStyle(.white.opacity(0.5))
        }
    }
}

// MARK: - Läuft

private struct RunningCard: View {
    @ObservedObject var model: AppModel

    private var fraction: Double {
        model.target > 0 ? min(Double(model.sent) / Double(model.target), 1) : 0
    }

    var body: some View {
        VStack(spacing: 22) {
            VStack(spacing: 6) {
                Text("Entferne Saves")
                    .font(.system(size: 18, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)

                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text("\(model.sent)")
                        .font(.system(size: 46, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                    Text("/ \(model.target)")
                        .font(.system(size: 22, weight: .medium, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(.white.opacity(0.45))
                }
            }

            ProgressView(value: fraction)
                .progressViewStyle(.linear)
                .tint(red)
                .scaleEffect(x: 1, y: 2.2, anchor: .center)

            if model.rejected > 0 {
                Text("\(model.rejected) hat TikTok abgelehnt")
                    .font(.system(size: 12))
                    .foregroundStyle(red.opacity(0.9))
            }

            Text("App im Vordergrund lassen und TikTok nicht parallel benutzen.")
                .font(.system(size: 12))
                .foregroundStyle(.white.opacity(0.45))
                .multilineTextAlignment(.center)

            Button {
                model.stopRun()
            } label: {
                Text("Anhalten")
                    .font(.system(size: 15, weight: .semibold, design: .rounded))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.16)))
                    .foregroundStyle(.white)
            }
            .buttonStyle(.plain)
        }
        .card()
    }
}

// MARK: - Fertig

private struct FinishedCard: View {
    @ObservedObject var model: AppModel

    var body: some View {
        VStack(spacing: 18) {
            Image(systemName: "checkmark.circle.fill")
                .font(.system(size: 54))
                .foregroundStyle(cyan)
                .padding(.top, 6)

            Text("\(model.removed) entfernt")
                .font(.system(size: 26, weight: .bold, design: .rounded))
                .foregroundStyle(.white)

            if model.rejected > 0 {
                Text("\(model.rejected) konnte TikTok nicht entfernen")
                    .font(.system(size: 13))
                    .foregroundStyle(.white.opacity(0.5))
            }

            if model.sent > model.removed {
                Text("TikTok hat nur \(model.removed) von \(model.sent) übernommen. Nochmal versuchen – die Liste wurde nachgezählt.")
                    .font(.system(size: 12))
                    .foregroundStyle(red.opacity(0.9))
                    .multilineTextAlignment(.center)
            }

            Text("Die Liste ist jetzt kürzer. Nochmal tippen, wenn weitere Saves weg sollen.")
                .font(.system(size: 13))
                .foregroundStyle(.white.opacity(0.5))
                .multilineTextAlignment(.center)

            VStack(spacing: 10) {
                Button {
                    model.scan()
                } label: {
                    Label("Neu zählen", systemImage: "arrow.clockwise")
                        .font(.system(size: 16, weight: .semibold, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 15)
                        .background(RoundedRectangle(cornerRadius: 16).fill(cyan))
                        .foregroundStyle(ink)
                }
                .buttonStyle(.plain)

                Button {
                    model.dismiss()
                } label: {
                    Text("Fertig")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(.white.opacity(0.6))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                }
                .buttonStyle(.plain)
            }
        }
        .card()
    }
}

// MARK: - Problem

private struct ProblemCard: View {
    @ObservedObject var model: AppModel

    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "exclamationmark.triangle.fill")
                .font(.system(size: 42))
                .foregroundStyle(red)
                .padding(.top, 6)

            Text(model.errorTitle.isEmpty ? "Das hat nicht geklappt" : model.errorTitle)
                .font(.system(size: 18, weight: .semibold, design: .rounded))
                .foregroundStyle(.white)
                .multilineTextAlignment(.center)

            if !model.errorDetail.isEmpty {
                DisclosureGroup("Details", isExpanded: $model.showDetail) {
                    Text(model.errorDetail)
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(.white.opacity(0.6))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 6)
                }
                .font(.system(size: 12))
                .foregroundStyle(.white.opacity(0.5))
                .padding(12)
                .background(RoundedRectangle(cornerRadius: 12).fill(.white.opacity(0.05)))
            }

            VStack(spacing: 10) {
                Button {
                    model.openTikTok()
                } label: {
                    Label("TikTok öffnen", systemImage: "safari")
                        .font(.system(size: 16, weight: .semibold, design: .rounded))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 15)
                        .background(RoundedRectangle(cornerRadius: 16).fill(cyan))
                        .foregroundStyle(ink)
                }
                .buttonStyle(.plain)

                Button {
                    model.scan()
                } label: {
                    Text("Erneut versuchen")
                        .font(.system(size: 14, weight: .medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(RoundedRectangle(cornerRadius: 14).stroke(.white.opacity(0.14)))
                        .foregroundStyle(.white.opacity(0.8))
                }
                .buttonStyle(.plain)
            }
        }
        .card()
    }
}

// MARK: - Fußnote

private struct FinePrint: View {
    var body: some View {
        Text("Nur deine Favoriten. Keine Videos, keine Likes, keine Kommentare. Endgültig, ohne Papierkorb.")
            .font(.system(size: 11))
            .foregroundStyle(.white.opacity(0.35))
            .multilineTextAlignment(.center)
            .padding(.horizontal, 10)
    }
}

// MARK: - Browser

struct BrowserSheet: View {
    @ObservedObject var model: AppModel

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("TikTok")
                    .font(.system(size: 16, weight: .semibold, design: .rounded))
                Spacer()
                Button {
                    model.showBrowser = false
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.white.opacity(0.7))
                        .frame(width: 30, height: 30)
                        .background(Circle().fill(.white.opacity(0.1)))
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(ink)

            WebViewHost(webView: model.webView)

            Text("Melde dich an. Danach übernimmt die App.")
                .font(.system(size: 11))
                .foregroundStyle(.white.opacity(0.4))
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity)
                .background(ink)
        }
        .background(ink)
        .preferredColorScheme(.dark)
    }
}

// MARK: - Protokoll

struct LogSheet: View {
    @ObservedObject var model: AppModel

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 3) {
                    ForEach(model.log.indices, id: \.self) { i in
                        Text(model.log[i])
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundStyle(.white.opacity(0.7))
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding(16)
            }
            .background(ink)
            .navigationTitle("Protokoll")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Zu") { model.showLog = false }
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}

// MARK: - Bausteine

private extension View {
    func card() -> some View {
        self
            .padding(22)
            .frame(maxWidth: .infinity)
            .background(
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(.white.opacity(0.055))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .stroke(.white.opacity(0.08), lineWidth: 1)
            )
    }
}

struct WebViewHost: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
