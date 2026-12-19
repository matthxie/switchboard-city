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
    func villageStore(_ key: String, _ json: String)
}

/// Owns the web view. Created when the window opens and released when it closes, so a closed window costs no
/// WebContent process.
final class Village: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let view: WKWebView
    weak var delegate: VillageDelegate?
    private(set) var ready = false
    private var lastSent: [String: Session] = [:]
    private var lastEdges: [Exchange] = []
    private var lastIslands: String?, lastPRs: String?   // the JSON last sent, so an unchanged map is not sent again
    private var active = true
    private var fps: Int
    private let loadedFps: Int   // the rate in the page URL
    private var moverFps: Int
    private let loadedMoverFps: Int

    let memoryStore: Bool

    /// saved: the village store (key -> JSON) from the app's preferences; nil keeps the store in memory (fixtures).
    init(fps: Int, moverFps: Int, scale: Int, saved: [String: String]?) {
        memoryStore = saved == nil
        self.fps = fps; loadedFps = fps
        self.moverFps = moverFps; loadedMoverFps = moverFps
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.suppressesIncrementalRendering = true
        cfg.setURLSchemeHandler(BundleSchemeHandler(root: Bundle.main.resourceURL!.appendingPathComponent("web")),
                                forURLScheme: BundleSchemeHandler.scheme)
        let ucc = WKUserContentController()
        if let saved, let data = try? JSONSerialization.data(withJSONObject: saved), let json = String(data: data, encoding: .utf8) {
            ucc.addUserScript(WKUserScript(source: "globalThis.sbStore = \(json);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if scale > 0 {
            // Draw the canvas at `scale` device pixels per CSS pixel (the page upscales it, pixelated): 1 cuts the
            // canvas, its cached layers and the sprite rasters to a quarter of a Retina build.
            ucc.addUserScript(WKUserScript(source: "Object.defineProperty(globalThis, 'devicePixelRatio', { get: () => \(scale) });",
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        cfg.userContentController = ucc
        view = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        ucc.add(WeakHandler(self), name: "sb")
        view.navigationDelegate = self
        view.setValue(false, forKey: "drawsBackground")
        view.allowsMagnification = false
        view.load(URLRequest(url: URL(string: "\(BundleSchemeHandler.scheme)://app/index.html?fps=\(fps)&moverFps=\(moverFps)\(saved == nil ? "&store=memory" : "")")!))
    }

    func teardown() {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "sb")
        view.stopLoading()
        view.removeFromSuperview()
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let body = m.body as? [String: Any] else { return }
        if body["ready"] != nil {
            ready = true
            // what changed while the page loaded
            if !active { view.evaluateJavaScript("sb.setActive(false)") }
            if fps != loadedFps { view.evaluateJavaScript("sb.setFps(\(fps))") }
            if moverFps != loadedMoverFps { view.evaluateJavaScript("sb.setMoverFps(\(moverFps))") }
            delegate?.villageReady()
        }
        if body.keys.contains("select") { delegate?.villageSelected(body["select"] as? String) }
        if let st = body["store"] as? [String: Any], let k = st["k"] as? String, let v = st["v"] as? String { delegate?.villageStore(k, v) }
    }

    // A WebContent process that dies (memory pressure) is reloaded; the roster is sent again in full.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        ready = false; lastSent = [:]; lastEdges = []; lastIslands = nil; lastPRs = nil
        webView.reload()
    }

    /// Sends the sessions that changed, the removed ids, and the edges, islands and ships if they changed. Nothing when
    /// nothing changed. islands: { handle: { name?, world? } }; prs: { handle: [{ id, state }] } (no titles, no repos).
    func apply(_ sessions: [Session], _ edges: [Exchange], islands: [String: [String: String]] = [:], prs: [String: [[String: Any]]] = [:]) {
        guard ready else { return }
        var upsert: [[String: Any]] = [], next: [String: Session] = [:]
        for s in sessions {
            next[s.id] = s
            if let old = lastSent[s.id], old.sameDrawn(s) { continue }
            upsert.append(s.drawn)
        }
        let remove = lastSent.keys.filter { next[$0] == nil }
        let edgesChanged = edges != lastEdges
        let islandsJSON = Self.json(islands), prsJSON = Self.json(prs)
        let islandsChanged = islandsJSON != lastIslands, prsChanged = prsJSON != lastPRs
        lastSent = next
        guard !upsert.isEmpty || !remove.isEmpty || edgesChanged || islandsChanged || prsChanged else { return }
        var diff: [String: Any] = ["upsert": upsert, "remove": remove]
        if edgesChanged { diff["exchanges"] = edges.map { ["id": $0.id, "from": $0.from, "to": $0.to] }; lastEdges = edges }
        if islandsChanged { diff["islands"] = islands; lastIslands = islandsJSON }
        if prsChanged { diff["prs"] = prs; lastPRs = prsJSON }
        call("apply", diff)
    }

    private static func json(_ o: Any) -> String? {
        (try? JSONSerialization.data(withJSONObject: o, options: [.sortedKeys])).flatMap { String(data: $0, encoding: .utf8) }
    }

    func setActive(_ on: Bool) {
        guard on != active else { return }
        active = on
        if ready { view.evaluateJavaScript("sb.setActive(\(on))") }
    }

    // MARK: scity

    /// The village's pixels, straight from the view (no screen capture).
    func png(width: CGFloat?, _ done: @escaping (Data?, String?) -> Void) {
        let c = WKSnapshotConfiguration()
        if let width { c.snapshotWidth = NSNumber(value: Double(width / (view.window?.backingScaleFactor ?? 2))) }
        view.takeSnapshot(with: c) { img, err in
            guard let img, let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil),
                  let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:]) else {
                return done(nil, err?.localizedDescription ?? "snapshot failed")
            }
            done(png, nil)
        }
    }

    func eval(_ js: String, _ done: @escaping (Any?, String?) -> Void) {
        view.evaluateJavaScript(js) { r, e in done(r, e.map { String(describing: $0) }) }
    }

    /// The WebContent process id (private WebKit key; nil when WebKit does not answer it).
    var webPid: Int32? {
        guard view.responds(to: Selector(("_webProcessIdentifier"))) else { return nil }
        return (view.value(forKey: "_webProcessIdentifier") as? NSNumber)?.int32Value
    }

    /// Drops the page's render caches (the window has been hidden a while); the next frame builds them again.
    func release() { if ready { view.evaluateJavaScript("sb.release()") } }

    func setFps(_ n: Int) {
        guard n != fps else { return }
        fps = n
        if ready { view.evaluateJavaScript("sb.setFps(\(n))") }
    }

    /// The movers' own frame rate (the Motion setting while the window is key; 0 behind another app).
    func setMoverFps(_ n: Int) {
        guard n != moverFps else { return }
        moverFps = n
        if ready { view.evaluateJavaScript("sb.setMoverFps(\(n))") }
    }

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
