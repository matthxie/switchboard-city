// Switchboard City: a native viewer of the live Switchboard roster as the shared village. AppKit shell, one WKWebView.
//
// Cost rules: the village draws only while the window is on screen (not closed, minimised, occluded, or behind a locked
// or sleeping screen). A closed window releases the web view and its WebContent process. The roster is read every 15 s
// while the window shows and every 60 s otherwise (the menu-bar count), with backoff after a failure.
import AppKit

let appName = "Switchboard City"
let repoURL = URL(string: "https://github.com/matthxie/switchboard-city")!

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, VillageDelegate {
    private let defaults = UserDefaults.standard
    private let source = RosterSource()
    private var window: NSWindow!
    private var village: Village?
    private let container = NSView()
    private let statusLine = NSTextField(labelWithString: "Connecting to Switchboard…")
    private let detail = NSTextField(wrappingLabelWithString: "")
    private let notice = NSTextField(wrappingLabelWithString: "")
    private var statusItem: NSStatusItem?
    private var timer: Timer?
    private var last = RosterResult(state: .starting)
    private var backoff: TimeInterval = 0
    private var selected: String?
    private var screenLocked = false, screensAsleep = false
    private var menuBarOnly: Bool { defaults.bool(forKey: "MenuBarOnly") }
    private var fps: Int { defaults.object(forKey: "FPS") as? Int ?? 4 }

    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.setActivationPolicy(menuBarOnly ? .accessory : .regular)
        buildMenu()
        buildWindow()
        setupStatusItem()
        observe()
        showWindow()
        poll()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if !hasVisibleWindows { showWindow() }
        return true
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    // MARK: window

    private func buildWindow() {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 720, height: 460),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: true)
        window.title = appName
        window.minSize = NSSize(width: 360, height: 260)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.backgroundColor = NSColor(srgbRed: 0x10 / 255, green: 0x24 / 255, blue: 0x3b / 255, alpha: 1)
        window.center()
        window.setFrameAutosaveName("VillageWindow")

        statusLine.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        statusLine.textColor = .secondaryLabelColor
        statusLine.lineBreakMode = .byTruncatingTail
        detail.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        detail.isSelectable = true
        detail.maximumNumberOfLines = 4
        detail.isHidden = true
        notice.font = .systemFont(ofSize: 13)
        notice.isSelectable = true
        notice.alignment = .left
        notice.isHidden = true

        let bar = NSStackView(views: [detail, statusLine])
        bar.orientation = .vertical
        bar.alignment = .leading
        bar.spacing = 4
        bar.edgeInsets = NSEdgeInsets(top: 6, left: 10, bottom: 8, right: 10)
        let root = NSView()
        for v in [container, bar, notice] as [NSView] { v.translatesAutoresizingMaskIntoConstraints = false; root.addSubview(v) }
        NSLayoutConstraint.activate([
            container.topAnchor.constraint(equalTo: root.topAnchor),
            container.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            container.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            container.bottomAnchor.constraint(equalTo: bar.topAnchor),
            bar.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            bar.bottomAnchor.constraint(equalTo: root.bottomAnchor),
            notice.centerYAnchor.constraint(equalTo: container.centerYAnchor),
            notice.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 32),
            notice.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -32),
        ])
        window.contentView = root
    }

    @objc func showWindow() {
        if village == nil {
            let v = Village(fps: fps)
            v.delegate = self
            v.view.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(v.view)
            NSLayoutConstraint.activate([
                v.view.topAnchor.constraint(equalTo: container.topAnchor), v.view.bottomAnchor.constraint(equalTo: container.bottomAnchor),
                v.view.leadingAnchor.constraint(equalTo: container.leadingAnchor), v.view.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            ])
            village = v
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        visibilityChanged()
    }

    func windowWillClose(_ n: Notification) {
        village?.teardown()
        village = nil
        selected = nil
        detail.isHidden = true
        DispatchQueue.main.async { self.visibilityChanged() }
    }

    func windowDidChangeOcclusionState(_ n: Notification) { visibilityChanged() }
    func windowDidMiniaturize(_ n: Notification) { visibilityChanged() }
    func windowDidDeminiaturize(_ n: Notification) { visibilityChanged() }

    private var onScreen: Bool {
        village != nil && window.isVisible && !window.isMiniaturized && window.occlusionState.contains(.visible)
            && !screenLocked && !screensAsleep
    }

    private var wasOnScreen = false
    private func visibilityChanged() {
        let on = onScreen
        village?.setActive(on)
        guard on != wasOnScreen else { return }
        wasOnScreen = on
        if on { village?.apply(last.sessions, last.exchanges) }
        schedule(after: on && backoff == 0 ? 0.3 : nil)
    }

    private func observe() {
        let dnc = DistributedNotificationCenter.default()
        dnc.addObserver(forName: .init("com.apple.screenIsLocked"), object: nil, queue: .main) { [weak self] _ in self?.screenLocked = true; self?.visibilityChanged() }
        dnc.addObserver(forName: .init("com.apple.screenIsUnlocked"), object: nil, queue: .main) { [weak self] _ in self?.screenLocked = false; self?.visibilityChanged() }
        let ws = NSWorkspace.shared.notificationCenter
        for (name, asleep) in [(NSWorkspace.screensDidSleepNotification, true), (NSWorkspace.screensDidWakeNotification, false),
                               (NSWorkspace.willSleepNotification, true), (NSWorkspace.didWakeNotification, false)] {
            ws.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in self?.screensAsleep = asleep; self?.visibilityChanged() }
        }
    }

    // MARK: roster

    private func schedule(after: TimeInterval? = nil) {
        timer?.invalidate()
        let base: TimeInterval = onScreen ? 15 : 60
        let wait = after ?? (backoff > 0 ? backoff : base)
        let t = Timer(timeInterval: wait, repeats: false) { [weak self] _ in self?.poll() }
        t.tolerance = min(10, wait * 0.2)   // lets macOS coalesce the wake-up
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }

    private func poll() {
        timer?.invalidate()
        source.fetch { [weak self] r in self?.received(r) }
    }

    private func received(_ r: RosterResult) {
        switch r.state {
        case .ok:
            backoff = 0
            last = r
            if onScreen { village?.apply(r.sessions, r.exchanges) }
        default:
            backoff = min(300, max(15, backoff * 2))
            last.state = r.state
        }
        render()
        schedule()
    }

    private func render() {
        let n = last.sessions.count, engineers = Set(last.sessions.map(\.engineer)).count
        var noticeText: String?
        switch last.state {
        case .starting: statusLine.stringValue = "Connecting to Switchboard…"
        case .ok:
            statusLine.stringValue = "\(n) session\(n == 1 ? "" : "s") on \(engineers) island\(engineers == 1 ? "" : "s")"
                + (last.needsMe > 0 ? " · \(last.needsMe) need\(last.needsMe == 1 ? "s" : "") you" : "")
                + " · updated \(Self.clock.string(from: Date()))"
        case .notInstalled:
            statusLine.stringValue = "Switchboard is not set up on this Mac."
            noticeText = """
            Switchboard City shows your team's Switchboard roster, so it needs the Switchboard client on this Mac.

            1. Install it (needs access to the SideShiftApp GitHub org):
               gh repo clone SideShiftApp/switchboard ~/.local/share/switchboard && ~/.local/share/switchboard/scripts/install.sh
            2. Run: switchboard setup
            3. Leave this window open. It checks again by itself.

            (Looked for \(source.home)/config.json.)
            """
        case .daemonDown:
            statusLine.stringValue = "The Switchboard daemon is not running. Retrying in \(Int(backoff)) s."
            noticeText = last.sessions.isEmpty ? """
            Switchboard is installed, but its background service (switchboardd) does not answer.

            Run: switchboard doctor
            If it reports a problem, run: switchboard setup
            """ : nil
        case .signIn(let code):
            statusLine.stringValue = "Switchboard sign-in needed (\(code)). Run: switchboard setup. Retrying in \(Int(backoff)) s."
            noticeText = last.sessions.isEmpty ? "This Mac's Switchboard sign-in expired or was removed (\(code)).\n\nRun: switchboard setup" : nil
        case .unreachable(let why):
            statusLine.stringValue = "\(why) Retrying in \(Int(backoff)) s." + (n > 0 ? " Showing the last roster." : "")
        }
        notice.stringValue = noticeText ?? ""
        notice.isHidden = noticeText == nil
        updateStatusItem()
        if let selected { showDetail(selected) }
    }

    private static let clock: DateFormatter = { let f = DateFormatter(); f.timeStyle = .short; return f }()

    // MARK: village callbacks

    func villageReady() {
        visibilityChanged()
        village?.apply(last.sessions, last.exchanges)
        if let path = ProcessInfo.processInfo.environment["SBCITY_SNAPSHOT"], !path.isEmpty {
            DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
                print("status:", self?.statusLine.stringValue ?? "")
                self?.village?.snapshot(to: path)
            }
        }
    }

    func villageSelected(_ id: String?) {
        selected = id
        if let id { showDetail(id) } else { detail.isHidden = true }
    }

    private func showDetail(_ id: String) {
        guard let s = last.sessions.first(where: { $0.id == id }) else { detail.isHidden = true; return }
        let where_ = [s.repo, s.branch].filter { !$0.isEmpty }.joined(separator: " · ")
        let head = "@\(s.engineer) / \(s.handle) — \(s.status.replacingOccurrences(of: "_", with: " "))" + (where_.isEmpty ? "" : "  (\(where_))")
        detail.stringValue = s.summary.isEmpty ? head : head + "\n" + s.summary
        detail.isHidden = false
    }

    // MARK: menu bar item

    private func setupStatusItem() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let img = NSImage(named: "StatusTemplate") { img.isTemplate = true; item.button?.image = img }
        item.button?.imagePosition = .imageLeading
        item.button?.toolTip = appName
        let m = NSMenu()
        m.addItem(withTitle: "Show Village", action: #selector(showWindow), keyEquivalent: "")
        m.addItem(.separator())
        m.addItem(withTitle: "Check for Updates…", action: #selector(checkForUpdates), keyEquivalent: "")
        m.addItem(withTitle: "Quit \(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        item.menu = m
        statusItem = item
    }

    private func updateStatusItem() {
        let n = last.needsMe
        statusItem?.button?.title = n > 0 ? " \(n)" : ""
        statusItem?.button?.toolTip = n > 0 ? "\(appName): \(n) need\(n == 1 ? "s" : "") you" : appName
    }

    // MARK: main menu

    private func buildMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem(); main.addItem(appItem)
        let app = NSMenu()
        app.addItem(withTitle: "About \(appName)", action: #selector(about), keyEquivalent: "")
        app.addItem(withTitle: "Check for Updates…", action: #selector(checkForUpdates), keyEquivalent: "")
        app.addItem(.separator())
        let mb = app.addItem(withTitle: "Menu Bar Only (No Dock Icon)", action: #selector(toggleMenuBarOnly(_:)), keyEquivalent: "")
        mb.state = menuBarOnly ? .on : .off
        app.addItem(.separator())
        app.addItem(withTitle: "Hide \(appName)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let others = app.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        others.keyEquivalentModifierMask = [.command, .option]
        app.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Quit \(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = app

        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "Window")
        win.addItem(withTitle: "Show Village", action: #selector(showWindow), keyEquivalent: "0")
        win.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winItem.submenu = win
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }

    @objc func about() {
        NSApp.activate(ignoringOtherApps: true)
        NSApp.orderFrontStandardAboutPanel(options: [
            .credits: NSAttributedString(string: "The live Switchboard roster as a pixel-art village.\nRead only.\n\(repoURL.absoluteString)",
                                         attributes: [.font: NSFont.systemFont(ofSize: 11)]),
        ])
    }

    @objc func toggleMenuBarOnly(_ item: NSMenuItem) {
        let on = !menuBarOnly
        defaults.set(on, forKey: "MenuBarOnly")
        item.state = on ? .on : .off
        NSApp.setActivationPolicy(on ? .accessory : .regular)
        if window.isVisible { DispatchQueue.main.async { self.window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) } }
    }

    @objc func checkForUpdates() {
        Updates.check { result in
            NSApp.activate(ignoringOtherApps: true)
            let a = NSAlert()
            switch result {
            case .upToDate(let v): a.messageText = "\(appName) \(v) is the latest version."
            case .available(let v, let page):
                a.messageText = "\(appName) \(v) is available."
                a.informativeText = "You have \(Updates.current). Update with: brew upgrade --cask switchboard-city\n(or download the zip from the release page)."
                a.addButton(withTitle: "Open Release Page"); a.addButton(withTitle: "Later")
                if a.runModal() == .alertFirstButtonReturn { NSWorkspace.shared.open(page) }
                return
            case .failed(let why): a.messageText = "Could not check for updates."; a.informativeText = why
            }
            a.runModal()
        }
    }
}

/// Reads the latest GitHub Release. Never downloads or installs anything.
enum Updates {
    enum Result { case upToDate(String), available(String, URL), failed(String) }
    static let current = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"

    static func check(_ done: @escaping (Result) -> Void) {
        var req = URLRequest(url: URL(string: "https://api.github.com/repos/matthxie/switchboard-city/releases/latest")!, timeoutInterval: 15)
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("SwitchboardCity/\(current)", forHTTPHeaderField: "User-Agent")
        let session = URLSession(configuration: .ephemeral)
        session.dataTask(with: req) { data, resp, err in
            let r: Result
            if let err { r = .failed(err.localizedDescription) }
            else if let code = (resp as? HTTPURLResponse)?.statusCode, code != 200 { r = .failed("GitHub answered HTTP \(code).") }
            else if let data, let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let tag = o["tag_name"] as? String {
                let v = tag.hasPrefix("v") ? String(tag.dropFirst()) : tag
                let page = (o["html_url"] as? String).flatMap(URL.init(string:)) ?? repoURL
                r = newer(v, than: current) ? .available(v, page) : .upToDate(current)
            } else { r = .failed("No release found.") }
            session.finishTasksAndInvalidate()
            DispatchQueue.main.async { done(r) }
        }.resume()
    }

    static func newer(_ a: String, than b: String) -> Bool {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) {
            let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
            if p != q { return p > q }
        }
        return false
    }
}

setvbuf(stdout, nil, _IOLBF, 0)
let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
