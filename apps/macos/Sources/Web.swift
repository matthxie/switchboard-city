// The village: one WKWebView that loads the package's ES modules from the app bundle through a custom URL scheme (no
// local server; file:// URLs cannot load modules). Swift sends only the roster changes to the page.
import AppKit
import WebKit

/// Serves Contents/Resources/web/ as sbcity://app/...
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "sbcity"
    private let root: URL
    init(root: URL) { self.root = root.standardizedFileURL }

    private static let types = ["js": "text/javascript", "mjs": "text/javascript", "html": "text/html", "json": "application/json",
                                "png": "image/png", "css": "text/css", "svg": "image/svg+xml", "webp": "image/webp"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let rel = url.path.hasPrefix("/") ? String(url.path.dropFirst()) : url.path
        let file = root.appendingPathComponent(rel.isEmpty ? "index.html" : rel).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!
            task.didReceive(r); task.didReceive(Data()); task.didFinish()
            return
        }
        let type = Self.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                headerFields: ["Content-Type": type, "Content-Length": String(data.count)])!
        task.didReceive(r)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

protocol VillageDelegate: AnyObject {
    func villageReady()
    func villageSelected(_ id: String?)
}

/// Owns the web view. Created when the window opens and released when it closes, so a closed window costs no
/// WebContent process.
final class Village: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let view: WKWebView
    weak var delegate: VillageDelegate?
    private(set) var ready = false
    private var lastSent: [String: Session] = [:]
    private var lastEdges: [Exchange] = []
    private var active = true

    init(fps: Int) {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.suppressesIncrementalRendering = true
        cfg.setURLSchemeHandler(BundleSchemeHandler(root: Bundle.main.resourceURL!.appendingPathComponent("web")),
                                forURLScheme: BundleSchemeHandler.scheme)
        let ucc = WKUserContentController()
        cfg.userContentController = ucc
        view = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        ucc.add(WeakHandler(self), name: "sb")
        view.navigationDelegate = self
        view.setValue(false, forKey: "drawsBackground")
        view.allowsMagnification = false
        view.load(URLRequest(url: URL(string: "\(BundleSchemeHandler.scheme)://app/index.html?fps=\(fps)")!))
    }

    func teardown() {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "sb")
        view.stopLoading()
        view.removeFromSuperview()
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let body = m.body as? [String: Any] else { return }
        if body["ready"] != nil { ready = true; delegate?.villageReady() }
        if body.keys.contains("select") { delegate?.villageSelected(body["select"] as? String) }
    }

    // A WebContent process that dies (memory pressure) is reloaded; the roster is sent again in full.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        ready = false; lastSent = [:]; lastEdges = []
        webView.reload()
    }

    /// Sends the sessions that changed, the removed ids and the edges if they changed. Nothing when nothing changed.
    func apply(_ sessions: [Session], _ edges: [Exchange]) {
        guard ready else { return }
        var upsert: [[String: Any]] = [], next: [String: Session] = [:]
        for s in sessions {
            next[s.id] = s
            if let old = lastSent[s.id], old.sameDrawn(s) { continue }
            upsert.append(s.drawn)
        }
        let remove = lastSent.keys.filter { next[$0] == nil }
        let edgesChanged = edges != lastEdges
        lastSent = next
        guard !upsert.isEmpty || !remove.isEmpty || edgesChanged else { return }
        var diff: [String: Any] = ["upsert": upsert, "remove": remove]
        if edgesChanged { diff["exchanges"] = edges.map { ["id": $0.id, "from": $0.from, "to": $0.to] }; lastEdges = edges }
        call("apply", diff)
    }

    func setActive(_ on: Bool) {
        guard on != active else { return }
        active = on
        if ready { view.evaluateJavaScript("sb.setActive(\(on))") }
    }

    /// Build checks only (SBCITY_SNAPSHOT=<png path>): writes a picture of the village and prints the engine stats.
    func snapshot(to path: String) {
        view.evaluateJavaScript("sb.stats()") { r, _ in print("stats:", r ?? "none") }
        view.takeSnapshot(with: nil) { img, err in
            guard let img, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let png = rep.representation(using: .png, properties: [:]) else { print("snapshot failed:", err as Any); return }
            try? png.write(to: URL(fileURLWithPath: path))
            print("snapshot:", path)
        }
    }

    func setFps(_ n: Int) { if ready { view.evaluateJavaScript("sb.setFps(\(n))") } }

    private func call(_ fn: String, _ arg: Any) {
        guard let data = try? JSONSerialization.data(withJSONObject: arg), let json = String(data: data, encoding: .utf8) else { return }
        view.evaluateJavaScript("sb.\(fn)(\(json))")
    }
}

/// WKUserContentController retains its handlers; this breaks the cycle.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}
