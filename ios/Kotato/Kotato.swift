import UIKit
import WebKit
import SafariServices
import AVFAudio

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
        return true
    }
}

final class GameScene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = Battlefield()
        self.window = window
        window.makeKeyAndVisible()
    }

    func sceneWillResignActive(_ scene: UIScene) {
        (window?.rootViewController as? Battlefield)?.background()
    }
}

final class MessageRelay: NSObject, WKScriptMessageHandler {
    weak var owner: Battlefield?
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: String] else { return }
        owner?.handle(body)
    }
}

final class Battlefield: UIViewController, WKNavigationDelegate {
    private var game: WKWebView!
    private let feedback = UIImpactFeedbackGenerator(style: .light)
    private let origin = URL(string: "https://kotato-online.smilingether32.chatgpt.site/")!
    #if DEBUG
    private let offlineTest = ProcessInfo.processInfo.arguments.contains("-KotatoOffline")
    #endif
    private var restarting = false
    private var lastPulse = 0.0

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        let settings = WKWebViewConfiguration()
        settings.allowsInlineMediaPlayback = true
        settings.mediaTypesRequiringUserActionForPlayback = []
        #if DEBUG
        // Keep a simulated sign-up and its retry queue out of the player's store.
        if offlineTest { settings.websiteDataStore = .nonPersistent() }
        #endif
        let relay = MessageRelay()
        relay.owner = self
        settings.userContentController.add(relay, name: "kotato")
        game = WKWebView(frame: .zero, configuration: settings)
        game.navigationDelegate = self
        game.allowsLinkPreview = false
        game.isOpaque = false
        game.backgroundColor = .clear
        game.scrollView.contentInsetAdjustmentBehavior = .never
        game.scrollView.bounces = false
        game.scrollView.pinchGestureRecognizer?.isEnabled = false
        game.translatesAutoresizingMaskIntoConstraints = false
        view.backgroundColor = UIColor(red: 0.09, green: 0.10, blue: 0.08, alpha: 1)
        view.addSubview(game)
        NSLayoutConstraint.activate([
            game.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            game.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            game.topAnchor.constraint(equalTo: view.topAnchor),
            game.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        start()
    }

    private func start() {
        guard let url = Bundle.main.url(forResource: "Game", withExtension: "html"),
              var content = try? String(contentsOf: url, encoding: .utf8) else {
            let notice = UILabel(frame: view.bounds.insetBy(dx: 24, dy: 0))
            notice.text = "Kotato’s game files are missing. Please reinstall the app."
            notice.textColor = .white
            notice.textAlignment = .center
            notice.numberOfLines = 0
            view.addSubview(notice)
            return
        }
        #if DEBUG
        if offlineTest {
            let rule = "connect-src " + origin.absoluteString + ";"
            guard content.contains(rule) else {
                assertionFailure("Cannot start an offline account test without its network restriction")
                return
            }
            content = content.replacingOccurrences(of: rule, with: "connect-src 'none';")
        }
        #endif
        // Everything executable is inside the signed bundle. A stable, first-party
        // HTTPS origin gives WebKit secure storage and Web Crypto between upgrades.
        game.loadHTMLString(content, baseURL: origin)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        let allow = action.targetFrame?.isMainFrame == true && action.navigationType == .other &&
            (url == origin || url?.absoluteString == "about:blank")
        decisionHandler(allow ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard !restarting else { return }
        restarting = true
        start()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        restarting = false
    }

    func background() {
        game?.evaluateJavaScript("window.kotatoNative?.background()", completionHandler: nil)
    }

    func handle(_ message: [String: String]) {
        switch message["action"] {
        case "pulse":
            let now = CACurrentMediaTime()
            guard now - lastPulse > 0.14 else { return }
            lastPulse = now
            feedback.impactOccurred()
        case "challenge":
            guard presentedViewController == nil, let code = message["value"],
                  code.utf8.count == 12,
                  code.range(of: "^K3[01]-[0-9A-HJKMNP-TV-Z]{4}-[0-9]{2}[0-9A-HJKMNP-TV-Z]$", options: .regularExpression) != nil else { return }
            let challenge = UIActivityViewController(activityItems: [code], applicationActivities: nil)
            challenge.popoverPresentationController?.sourceView = view
            challenge.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            present(challenge, animated: true)
        case "share":
            guard presentedViewController == nil, let link = message["value"],
                  let url = URL(string: link), url.scheme == "https", url.host == "hihihi909.github.io",
                  url.path == "/kotato/play" || url.path == "/kotato/play/",
                  url.user == nil, url.password == nil, url.port == nil,
                  url.fragment == nil, url.query == nil || url.query?.range(of: "^room=[a-f0-9]{12}$", options: .regularExpression) != nil else { return }
            let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = view
            share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            present(share, animated: true)
        case "copy":
            guard presentedViewController == nil, let text = message["value"],
                  text.utf8.count < 40000, let data = text.data(using: .utf8),
                  let object = try? JSONSerialization.jsonObject(with: data) as? [String: String],
                  object["format"] == "kotato-1", Set(object.keys) == ["format","iv","salt","data"],
                  object["data"]?.range(of: "^[a-f0-9]+$", options: .regularExpression) != nil else { return }
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
            let file = folder.appendingPathComponent("Kotato-offline.json")
            do {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
                try data.write(to: file, options: [.atomic, .completeFileProtection])
                let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
                sheet.popoverPresentationController?.sourceView = view
                sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                sheet.completionWithItemsHandler = { _, _, _, _ in
                    try? FileManager.default.removeItem(at: folder)
                }
                present(sheet, animated: true)
            } catch {
                try? FileManager.default.removeItem(at: folder)
                let notice = UIAlertController(title: "Unable to save file", message: "Check your device storage and try again.", preferredStyle: .alert)
                notice.addAction(UIAlertAction(title: "OK", style: .default))
                present(notice, animated: true)
            }
        case "google":
            guard let url = URL(string: "https://kotato-game.web.app/google/") else { return }
            UIApplication.shared.open(url)
        case "page":
            guard presentedViewController == nil, let path = message["value"],
                  ["support/","privacy/","play/check.html"].contains(path),
                  let url = URL(string: "https://hihihi909.github.io/kotato/" + path) else { return }
            present(SFSafariViewController(url: url), animated: true)
        #if DEBUG
        case "ready":
            let flag = UILabel(frame: CGRect(x: 0, y: 0, width: 1, height: 1))
            flag.accessibilityIdentifier = "Kotato crypto ready"
            flag.text = "Ready"
            flag.textColor = .clear
            flag.isAccessibilityElement = true
            view.addSubview(flag)
        #endif
        default: break
        }
    }
}
