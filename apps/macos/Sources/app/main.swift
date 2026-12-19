// Switchboard City: a native viewer of the live Switchboard roster as the shared village. AppKit shell, one WKWebView.
//
// Cost rules: the village draws only while the window is on screen (not closed, minimised, occluded, or behind a locked
// or sleeping screen), at FPS while the window is key and FPSBackground (default 0: on a change only) behind another
// app. Off screen 30 s, the page drops its render caches; 10 minutes, the web view goes. A closed window releases the web
// view and its WebContent process. The roster is read every 15 s while the window shows and every 60 s otherwise (the
// menu-bar count), with backoff after a failure. GitHub (island files, pull request ships; GitHub.swift) is read once at
// launch and then only while the window is on screen.
import AppKit

let appName = "Switchboard City"
let repoURL = URL(string: "https://github.com/matthxie/switchboard-city")!

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, VillageDelegate {
    private let defaults = UserDefaults.standard
    private let source = RosterSource()
    private let github = GitHubSource()
    private var editingIsland = false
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
    /// Frame rate while the window shows but is not the key window (the user works in another app): 0 draws only on a
    /// change (a roster poll, a click), which keeps a visible village near 0% CPU.
    private var backgroundFps: Int { defaults.object(forKey: "FPSBackground") as? Int ?? 0 }
    private var frameRate: Int { window.isKeyWindow && NSApp.isActive ? fps : min(fps, backgroundFps) }
    /// Motion (View menu): how often the movers (the monorail) move between two ambient frames while the window is key.
    /// Smooth 60, Balanced 30 (default), Battery Saver 0 (with the ambient frames only, as before). Behind another app: 0.
    private static let motions: [(key: String, title: String, fps: Int)] = [("smooth", "Smooth", 60), ("balanced", "Balanced", 30), ("battery", "Battery Saver", 0)]
    private var motion: String { Self.motions.contains { $0.key == defaults.string(forKey: "Motion") } ? defaults.string(forKey: "Motion")! : "balanced" }
    private var moverRate: Int { window.isKeyWindow && NSApp.isActive ? Self.motions.first { $0.key == motion }!.fps : 0 }
    private var motionItems: [NSMenuItem] = []
    private var fixture: String?            // scity fixture: draw this file instead of the live roster
    private var lastPollAt: Date?, nextPollAt: Date?
    private var control: ControlServer?

    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.setActivationPolicy(menuBarOnly ? .accessory : .regular)
        buildMenu()
        buildWindow()
        setupStatusItem()
        observe()
        github.onChange = { [weak self] in
            guard let self else { return }
            if self.onScreen { self.pushVillage() }
            self.render()
        }
        github.start()
        showWindow()
        poll()
        control = ControlServer { [weak self] req, reply in self?.command(req, reply) ?? reply(["ok": false]) }
        control?.start()
    }

    func applicationWillTerminate(_ n: Notification) { control?.stop() }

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
        detail.maximumNumberOfLines = 9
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
        makeVillage()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        visibilityChanged()
    }

    private func makeVillage() {
        unloaded = false
        if village == nil {
            let v = Village(fps: frameRate, moverFps: moverRate, scale: defaults.object(forKey: "PixelScale") as? Int ?? 1, saved: fixture == nil ? (defaults.dictionary(forKey: "VillageStore") as? [String: String] ?? [:]) : nil)
            v.delegate = self
            v.view.translatesAutoresizingMaskIntoConstraints = false
            container.addSubview(v.view)
            NSLayoutConstraint.activate([
                v.view.topAnchor.constraint(equalTo: container.topAnchor), v.view.bottomAnchor.constraint(equalTo: container.bottomAnchor),
                v.view.leadingAnchor.constraint(equalTo: container.leadingAnchor), v.view.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            ])
            village = v
        }
    }

    func windowWillClose(_ n: Notification) {
        village?.teardown()
        village = nil
        unloaded = false; releaseWork?.cancel(); unloadWork?.cancel()
        selected = nil
        detail.isHidden = true
        DispatchQueue.main.async { self.visibilityChanged() }
    }

    func windowDidChangeOcclusionState(_ n: Notification) { visibilityChanged() }
    func windowDidBecomeKey(_ n: Notification) { village?.setFps(frameRate); village?.setMoverFps(moverRate) }
    func windowDidResignKey(_ n: Notification) { village?.setFps(frameRate); village?.setMoverFps(moverRate) }
    func windowDidMiniaturize(_ n: Notification) { visibilityChanged() }
    func windowDidDeminiaturize(_ n: Notification) { visibilityChanged() }

    private var windowShows: Bool {
        window.isVisible && !window.isMiniaturized && window.occlusionState.contains(.visible) && !screenLocked && !screensAsleep
    }
    private var onScreen: Bool { village != nil && windowShows }

    private var wasOnScreen = false
    private var releaseWork: DispatchWorkItem?, unloadWork: DispatchWorkItem?
    private var releaseAfter: TimeInterval { defaults.object(forKey: "ReleaseAfterS") as? Double ?? 30 }
    private var unloadAfter: TimeInterval { defaults.object(forKey: "UnloadAfterS") as? Double ?? 600 }
    private var unloaded = false   // the web view was released while the window stayed open (hidden a long while)
    private func visibilityChanged() {
        if unloaded && village == nil && windowShows { makeVillage() }   // back on screen: load the village again
        let on = onScreen
        village?.setActive(on)
        village?.setFps(frameRate)
        village?.setMoverFps(moverRate)
        github.setVisible(on)
        guard on != wasOnScreen else { return }
        wasOnScreen = on
        // Hidden a while (minimised, covered, locked): the page drops its render caches (showing it again rebuilds them);
        // hidden a long while: the web view and its WebContent process go, as on close (showing it again reloads it).
        releaseWork?.cancel(); releaseWork = nil; unloadWork?.cancel(); unloadWork = nil
        if !on, village != nil {
            let r = DispatchWorkItem { [weak self] in self?.village?.release() }
            let u = DispatchWorkItem { [weak self] in
                guard let self, self.village != nil, !self.windowShows else { return }
                self.village?.teardown(); self.village = nil; self.unloaded = true
                self.selected = nil; self.detail.isHidden = true
            }
            releaseWork = r; unloadWork = u
            DispatchQueue.main.asyncAfter(deadline: .now() + releaseAfter, execute: r)
            DispatchQueue.main.asyncAfter(deadline: .now() + unloadAfter, execute: u)
        }
        if on { pushVillage() }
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
        nextPollAt = nil
        if fixture != nil { return }
        let base: TimeInterval = onScreen ? 15 : 60
        let wait = after ?? (backoff > 0 ? backoff : base)
        let t = Timer(timeInterval: wait, repeats: false) { [weak self] _ in self?.poll() }
        t.tolerance = min(10, wait * 0.2)   // lets macOS coalesce the wake-up
        RunLoop.main.add(t, forMode: .common)
        timer = t
        nextPollAt = Date().addingTimeInterval(wait)
    }

    private func poll() {
        timer?.invalidate()
        if fixture != nil { return }
        lastPollAt = Date()
        source.fetch { [weak self] r in if self?.fixture == nil { self?.received(r) } }
    }

    private func received(_ r: RosterResult) {
        switch r.state {
        case .ok:
            backoff = 0
            last = r
            if onScreen { pushVillage() }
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
        if github.tokenChecked && !github.hasToken && fixture == nil {
            statusLine.stringValue += " · Ships off: sign in with `gh auth login`"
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
        pushVillage()
    }

    /// The roster, island files and ships to the page; Village.apply sends only what changed.
    private func pushVillage() {
        village?.apply(last.sessions, last.exchanges, islands: github.drawnIslands, prs: github.drawnPRs)
    }

    func villageStore(_ key: String, _ json: String) {
        guard fixture == nil else { return }
        var d = defaults.dictionary(forKey: "VillageStore") as? [String: String] ?? [:]
        d[key] = json
        defaults.set(d, forKey: "VillageStore")
    }

    func villageSelected(_ id: String?) {
        selected = id
        if let id { showDetail(id) } else { detail.isHidden = true }
    }

    /// A villager (sb:<engineer>:<handle>) or an island (an engineer handle). PR titles appear only here, for a selection.
    private func showDetail(_ id: String) {
        var lines: [String] = [], engineer: String
        if let s = last.sessions.first(where: { $0.id == id }) {
            engineer = s.engineer
            let where_ = [s.repo, s.branch].filter { !$0.isEmpty }.joined(separator: " · ")
            lines.append("@\(s.engineer) / \(s.handle) — \(s.status.replacingOccurrences(of: "_", with: " "))" + (where_.isEmpty ? "" : "  (\(where_))"))
            if !s.summary.isEmpty { lines.append(s.summary) }
        } else if github.islands[id] != nil || last.sessions.contains(where: { $0.engineer == id }) {
            engineer = id
            let i = github.islands[id]
            lines.append("@\(id)'s island" + (i?.name.map { " “\($0)”" } ?? "") + (i?.world.map { " · \($0)" } ?? ""))
        } else { detail.isHidden = true; return }
        let ships = github.prs[engineer] ?? []
        for p in ships.prefix(5) { lines.append("\(p.state == "open" ? "○" : "●") \(p.repo)#\(p.number) \(p.title)") }
        if ships.count > 5 { lines.append("+ \(ships.count - 5) more pull requests") }
        detail.stringValue = lines.joined(separator: "\n")
        detail.isHidden = false
    }

    // MARK: scity (inspection CLI)

    private func reloadVillage() {
        village?.teardown(); village = nil
        showWindow()
    }

    private func command(_ req: [String: Any], _ reply: @escaping ([String: Any]) -> Void) {
        let cmd = req["cmd"] as? String ?? ""
        let fail = { (why: String) in reply(["ok": false, "error": why]) }
        let needVillage = { () -> Village? in
            guard let v = self.village, v.ready else { fail("the village window is closed or still loading; run: scity do show"); return nil }
            return v
        }
        switch cmd {
        case "png":
            // The PNG goes back to the CLI, which writes the file: the app never writes to a path a caller names.
            guard let v = needVillage() else { return }
            // draw the current camera first: a covered or idle window has not drawn since its last change
            v.eval("sb.drawNow()") { _, _ in
                v.png(width: (req["width"] as? NSNumber).map { CGFloat($0.doubleValue) }) { png, err in
                    png != nil ? reply(["ok": true, "png": png!.base64EncodedString()]) : fail(err ?? "snapshot failed")
                }
            }
        case "scene":
            guard let v = needVillage() else { return }
            v.eval("sb.scene()") { r, err in
                guard let str = r as? String, let o = try? JSONSerialization.jsonObject(with: Data(str.utf8)) else { return fail(err ?? "no scene") }
                reply(["ok": true, "scene": o])
            }
        case "state":
            state(sample: min(120, max(1, (req["sample"] as? NSNumber)?.doubleValue ?? 1)), reply)
        case "do":
            let action = req["action"] as? String ?? "", arg = req["arg"] as? String ?? ""
            switch action {
            case "show": showWindow(); reply(["ok": true])
            case "hide": window.performClose(nil); reply(["ok": true])
            case "minimize": window.miniaturize(nil); reply(["ok": true])
            case "motion":
                // a number: that rate now, not saved, until the window's focus changes (to measure a rate off the menu)
                if let n = Int(arg), n >= 0, n <= 60 { village?.setMoverFps(n); return reply(["ok": true, "moverFps": n, "saved": false]) }
                guard let item = motionItems.first(where: { ($0.representedObject as? String) == arg }) else {
                    return fail("motion needs \(Self.motions.map(\.key).joined(separator: " | ")) or a rate 0...60 (not saved)")
                }
                setMotion(item); reply(["ok": true, "motion": motion, "moverFps": moverRate])
            case "deminimize": window.deminiaturize(nil); reply(["ok": true])
            case "reload":
                reloadVillage()
                if fixture == nil { backoff = 0; poll() }
                reply(["ok": true])
            case "select":
                guard let v = needVillage() else { return }
                guard let data = try? JSONSerialization.data(withJSONObject: [arg], options: .fragmentsAllowed),
                      let lit = String(data: data, encoding: .utf8) else { return fail("bad id") }
                v.eval("sb.select(\(lit)[0])") { r, err in
                    (r as? Bool) == true ? reply(["ok": true, "selected": arg, "detail": self.detail.stringValue])
                        : fail(err ?? "no villager \(arg) (ids look like sb:<engineer>:<handle>; see scity scene)")
                }
            case "zoom":
                let step = ["in": "sb.zoomStep(1)", "out": "sb.zoomStep(-1)", "fit": "sb.fit()"][arg]
                guard step != nil || (Double(arg) ?? 0) > 0 else { return fail("zoom needs a level (e.g. 1 or 0.5; the nearest level is used) or in | out | fit") }
                guard let v = needVillage() else { return }
                v.eval(step ?? "sb.zoom(\(Double(arg)!))") { r, err in r != nil ? reply(["ok": true, "camera": r!]) : fail(err ?? "zoom failed") }
            case "camera":
                let xy = arg.split(separator: ",").compactMap { Double($0.trimmingCharacters(in: .whitespaces)) }
                guard xy.count == 2 else { return fail("camera needs x,y in tiles, e.g. 40,38") }
                guard let v = needVillage() else { return }
                v.eval("sb.camera(\(xy[0]), \(xy[1]))") { r, err in r != nil ? reply(["ok": true, "camera": r!]) : fail(err ?? "camera failed") }
            case "edit-island":
                var name: String?, world: String?, dry = false
                for a in req["args"] as? [String] ?? [arg] {
                    if a == "--dry-run" { dry = true }
                    else if a.hasPrefix("name=") { name = String(a.dropFirst(5)); if name!.isEmpty { name = nil } }
                    else if a.hasPrefix("world=") { world = String(a.dropFirst(6)); if world!.isEmpty { world = nil } }
                    else if !a.isEmpty { return fail("edit-island: unknown argument \(a) (name=<n> world=<id> [--dry-run])") }
                }
                worlds { list in
                    let ids = list.map(\.id)
                    if let err = IslandEditor.validate(handle: self.source.me, name: name, world: world, worlds: ids) {
                        return reply(["ok": false, "error": err, "worlds": ids])
                    }
                    let draft = IslandEditor.Draft(handle: self.source.me!, github: nil, name: name, world: world,
                                                   decorJSON: self.github.islands[self.source.me!]?.decorJSON)
                    IslandEditor.submit(draft, dryRun: dry) { out in
                        switch out {
                        case .dryRun(let plan): reply(["ok": true, "dryRun": plan])
                        case .opened(let url): reply(["ok": true, "pr": url.absoluteString])
                        case .needsGh(let json): reply(["ok": false, "error": "gh is missing or not signed in; run: \(IslandEditor.fix)", "json": json])
                        case .failed(let why): fail(why)
                        }
                    }
                }
            default: fail("do: select <id> | zoom <level>|in|out|fit | camera x,y | motion smooth|balanced|battery | reload | show | hide | minimize | deminimize | edit-island name=<n> world=<id> [--dry-run]")
            }
        case "fixture":
            if req["live"] as? Bool == true {
                guard fixture != nil else { return reply(["ok": true, "mode": "live"]) }
                fixture = nil
                last = RosterResult(state: .starting)
                reloadVillage()
                backoff = 0; poll()
                return reply(["ok": true, "mode": "live"])
            }
            guard let data = req["data"] as? [String: Any] else { return fail("fixture needs the file's JSON in data") }
            do {
                let r = try source.loadFixture(data)
                let wasFixture = fixture != nil
                fixture = req["name"] as? String ?? "fixture"
                timer?.invalidate(); nextPollAt = nil
                last = r
                if !wasFixture { reloadVillage() } else { pushVillage() }
                render()
                reply(["ok": true, "mode": "fixture", "sessions": r.sessions.count])
            } catch { fail("fixture: \(error.localizedDescription)") }
        default:
            fail("unknown command \(cmd)")
        }
    }

    private func state(sample: Double, _ reply: @escaping ([String: Any]) -> Void) {
        let iso = ISO8601DateFormatter()
        let stateName: String
        switch last.state {
        case .starting: stateName = "starting"
        case .ok: stateName = "ok"
        case .notInstalled: stateName = "not-installed"
        case .daemonDown: stateName = "daemon-down"
        case .signIn(let c): stateName = "sign-in-needed: \(c)"
        case .unreachable(let w): stateName = "unreachable: \(w)"
        }
        var why: [String] = []
        if village == nil { why.append(unloaded ? "unloaded (hidden \(Int(unloadAfter)) s)" : "window closed") }
        if window.isMiniaturized { why.append("minimised") }
        if village != nil && !window.isMiniaturized && !window.occlusionState.contains(.visible) { why.append("occluded") }
        if screenLocked { why.append("screen locked") }
        if screensAsleep { why.append("display asleep") }
        var out: [String: Any] = [
            "ok": true, "version": Updates.current,
            "source": [
                "mode": fixture == nil ? "live" : "fixture", "fixture": fixture as Any, "state": stateName,
                "socket": source.home + "/agent.sock", "me": source.me as Any,
                "sessions": last.sessions.count, "needsYou": last.needsMe,
                "lastPollAt": lastPollAt.map(iso.string(from:)) as Any, "nextPollAt": nextPollAt.map(iso.string(from:)) as Any,
                "intervalS": fixture != nil ? 0 : (onScreen ? 15 : 60), "backoffS": backoff,
            ] as [String: Any],
            "status": statusLine.stringValue, "notice": notice.isHidden ? NSNull() : notice.stringValue as Any,
            "github": github.state(),
        ]
        let pids: [(String, Int32?)] = [("app", getpid()), ("web", village?.webPid)]
        let before = pids.map { ($0.0, $0.1, $0.1.flatMap(ProcStats.usage)) }
        let finish = { (loop: [String: Any]?) in
            DispatchQueue.main.asyncAfter(deadline: .now() + sample) {
                var procs: [String: Any] = [:]
                for (name, pid, b) in before {
                    guard let pid, let b, let a = ProcStats.usage(pid) else { continue }
                    procs[name] = ["pid": pid, "rssMB": (Double(a.rss) / 104_857.6).rounded() / 10, "footprintMB": (Double(a.footprint) / 104_857.6).rounded() / 10,
                                   "cpuPct": (Double(a.cpuNs - b.cpuNs) / 1e7 / sample * 100).rounded() / 100, "sampleS": sample]
                }
                let active = loop?["active"] as? Bool ?? false, fps = loop?["fps"] as? Int ?? 0
                let renderState = !why.isEmpty || !active ? "paused" : fps > 0 ? "running" : "idle"
                out["render"] = ["state": renderState, "why": why.isEmpty ? (renderState == "idle" ? "fps 0: draws only on a change" : "on screen") : why.joined(separator: ", "),
                                 "loop": loop as Any, "fps": self.fps, "fpsBackground": self.backgroundFps, "key": self.window.isKeyWindow && NSApp.isActive,
                                 "motion": self.motion, "moverFps": self.moverRate,
                                 "reduceMotion": NSWorkspace.shared.accessibilityDisplayShouldReduceMotion] as [String: Any]
                out["process"] = procs
                reply(out)
            }
        }
        if let v = village, v.ready {
            v.eval("JSON.stringify(sb.scene ? JSON.parse(sb.scene()).loop : null)") { r, _ in
                finish((r as? String).flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) as? [String: Any] })
            }
        } else { finish(nil) }
    }

    // MARK: menu bar item

    private func setupStatusItem() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let img = NSImage(named: "StatusTemplate") { img.isTemplate = true; item.button?.image = img }
        item.button?.imagePosition = .imageLeading
        item.button?.toolTip = appName
        let m = NSMenu()
        m.addItem(withTitle: "Show Village", action: #selector(showWindow), keyEquivalent: "")
        m.addItem(withTitle: "Edit My Island…", action: #selector(editIsland), keyEquivalent: "")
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
        app.addItem(withTitle: "Edit My Island…", action: #selector(editIsland), keyEquivalent: "")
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

        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Zoom In", action: #selector(zoomIn), keyEquivalent: "=")
        viewMenu.addItem(withTitle: "Zoom Out", action: #selector(zoomOut), keyEquivalent: "-")
        let fit = viewMenu.addItem(withTitle: "Fit Town", action: #selector(zoomFit), keyEquivalent: "0")
        fit.keyEquivalentModifierMask = [.command, .option]
        viewMenu.addItem(.separator())
        let motionItem = viewMenu.addItem(withTitle: "Motion", action: nil, keyEquivalent: "")
        let motionMenu = NSMenu(title: "Motion")
        motionItems = Self.motions.map { m in
            let it = motionMenu.addItem(withTitle: m.title, action: #selector(setMotion(_:)), keyEquivalent: "")
            it.representedObject = m.key
            it.state = m.key == motion ? .on : .off
            return it
        }
        motionItem.submenu = motionMenu
        viewItem.submenu = viewMenu

        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "Window")
        win.addItem(withTitle: "Show Village", action: #selector(showWindow), keyEquivalent: "0")
        win.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winItem.submenu = win
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }

    // View menu: steps through the page's zoom ladder (sb.zoomStep), or fits the town (sb.fit)
    @objc func zoomIn() { village?.eval("sb.zoomStep(1)") { _, _ in } }
    @objc func zoomOut() { village?.eval("sb.zoomStep(-1)") { _, _ in } }
    @objc func zoomFit() { village?.eval("sb.fit()") { _, _ in } }
    @objc func setMotion(_ item: NSMenuItem) {
        guard let key = item.representedObject as? String else { return }
        defaults.set(key, forKey: "Motion")
        for it in motionItems { it.state = (it.representedObject as? String) == key ? .on : .off }
        village?.setMoverFps(moverRate)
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

    // MARK: Edit My Island

    /// The village's worlds: from the page when it is open, else the bundled list.
    private func worlds(_ done: @escaping ([(id: String, name: String)]) -> Void) {
        let fallback = IslandEditor.bundledWorlds().map { (id: $0, name: $0) }
        guard let v = village, v.ready else { return done(fallback) }
        v.eval("sb.worlds()") { r, _ in
            guard let s = r as? String, let arr = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [[String: Any]] else { return done(fallback) }
            let list = arr.compactMap { w in (w["id"] as? String).map { (id: $0, name: w["name"] as? String ?? $0) } }
            done(list.isEmpty ? fallback : list)
        }
    }

    @objc func editIsland() {
        guard !editingIsland else { return }
        editingIsland = true
        worlds { [self] list in
            let me = source.me, mine = me.flatMap { github.islands[$0] }
            var name = mine?.name, world = mine?.world, error: String?
            if me == nil { error = "Your Switchboard handle is not known yet (is Switchboard set up and running?)." }
            while true {
                guard let picked = IslandEditor.ask(name: name, world: world, worlds: list, error: error) else { editingIsland = false; return }
                (name, world) = picked
                error = IslandEditor.validate(handle: source.me, name: name, world: world, worlds: list.map(\.id))
                if error == nil { break }
            }
            let handle = source.me!
            let draft = IslandEditor.Draft(handle: handle, github: nil, name: name, world: world, decorJSON: mine?.decorJSON)
            let before = statusLine.stringValue
            statusLine.stringValue = "Opening a pull request for your island…"
            IslandEditor.submit(draft, dryRun: false) { [self] out in
                editingIsland = false
                statusLine.stringValue = before
                render()
                let a = NSAlert()
                switch out {
                case .opened(let url):
                    a.messageText = "Pull request opened"
                    a.informativeText = "\(url.absoluteString)\n\nYour island changes when it is merged."
                    a.addButton(withTitle: "Open in Browser"); a.addButton(withTitle: "Close")
                    NSApp.activate(ignoringOtherApps: true)
                    if a.runModal() == .alertFirstButtonReturn { NSWorkspace.shared.open(url) }
                case .needsGh(let json): IslandEditor.showNeedsGh(handle: handle, json: json)
                case .failed(let why):
                    a.messageText = "Could not open the pull request"; a.informativeText = why; a.alertStyle = .warning
                    NSApp.activate(ignoringOtherApps: true); a.runModal()
                case .dryRun: break
                }
            }
        }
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
