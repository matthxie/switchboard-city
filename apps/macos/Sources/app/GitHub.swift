// GitHub reads: the public island files of the package repo, and each islander's recent pull requests (the ships).
//
// Island files (islands/<handle>.json) are public; they are the only thing this app caches on disk, under
// ~/Library/Caches/<bundle id>/islands/. Pull request data (ids, titles, states) stays in memory and is never logged.
// The viewer's GitHub token comes from `gh auth token` once at launch and stays in memory only.
//
// Schedule: islands once at launch, then at most every 10 min while the window is on screen; pull requests every 5 min
// while the window is on screen and never while it is hidden. Every request is conditional (ETag / If-None-Match).
import Foundation

let islandsRepo = "matthxie/switchboard-city"

struct IslandFile: Equatable {
    let handle: String
    let github: String?
    let name: String?
    let world: String?
    let decorJSON: String?      // kept as is, so "Edit My Island" does not drop it

    /// What the page gets (adapter input `islands[handle]`).
    var drawn: [String: String] {
        var d: [String: String] = [:]
        if let name { d["name"] = name }
        if let world { d["world"] = world }
        return d
    }
}

struct PullRef: Equatable {
    let repo: String
    let number: Int
    let title: String
    let state: String          // open | merged

    /// A stable number from repo and PR number, used when two repos give one person the same PR number.
    var hashedNumber: Int {
        var h: UInt32 = 2_166_136_261
        for b in "\(repo)#\(number)".utf8 { h = (h ^ UInt32(b)) &* 16_777_619 }
        return 1_000_000 + Int(h % 8_000_000)
    }
}

/// The package's island rules (handle pattern, name length). The world list comes from the page or the bundle.
enum IslandRules {
    static let maxName = 40
    static func validHandle(_ s: String) -> Bool { s.range(of: "^[a-z0-9][a-z0-9-]{0,38}$", options: .regularExpression) != nil }
    static func validLogin(_ s: String) -> Bool { s.range(of: "^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$", options: .regularExpression) != nil }

    /// Lenient: a bad optional field is dropped with a warning; a file without a valid handle that matches its name is skipped.
    static func parse(_ data: Data, file: String, warn: (String) -> Void) -> IslandFile? {
        guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { warn("\(file): not a JSON object; skipped"); return nil }
        let stem = (file as NSString).deletingPathExtension
        guard let handle = o["handle"] as? String, validHandle(handle) else { warn("\(file): bad or missing handle; skipped"); return nil }
        guard handle == stem else { warn("\(file): handle \"\(handle)\" does not match the file name; skipped"); return nil }
        var github: String? = nil, name: String? = nil, world: String? = nil, decor: String? = nil
        if let g = o["github"] {
            if let g = g as? String, validLogin(g) { github = g } else { warn("\(file): bad github login; no ships") }
        }
        if let n = o["name"], !(n is NSNull) {
            if let n = n as? String, !n.trimmingCharacters(in: .whitespaces).isEmpty, n.count <= maxName { name = n }
            else { warn("\(file): name must be 1-\(maxName) characters; not drawn") }
        }
        if let w = o["world"], !(w is NSNull) {
            if let w = w as? String, !w.isEmpty, w.count <= 80 { world = w } else { warn("\(file): bad world; not used") }
        }
        if let d = o["decor"], !(d is NSNull), JSONSerialization.isValidJSONObject(d),
           let data = try? JSONSerialization.data(withJSONObject: d, options: [.sortedKeys]) { decor = String(data: data, encoding: .utf8) }
        return IslandFile(handle: handle, github: github, name: name, world: world, decorJSON: decor)
    }
}

/// Runs the GitHub CLI (`gh`) with the user's own sign-in. Blocking: call it off the main thread.
enum GhCLI {
    static var path: String? {
        let env = ProcessInfo.processInfo.environment["PATH"] ?? ""
        let dirs = ["/opt/homebrew/bin", "/usr/local/bin"] + env.split(separator: ":").map(String.init)
        return dirs.map { $0 + "/gh" }.first { FileManager.default.isExecutableFile(atPath: $0) }
    }

    struct Result { let code: Int32; let out: String; let err: String; var ok: Bool { code == 0 } }

    static func run(_ args: [String], timeout: TimeInterval = 30, stdin: String? = nil) -> Result {
        guard let gh = path else { return Result(code: 127, out: "", err: "gh is not installed") }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: gh)
        p.arguments = args
        p.currentDirectoryURL = URL(fileURLWithPath: NSTemporaryDirectory())
        var env = ProcessInfo.processInfo.environment
        env["GH_PROMPT_DISABLED"] = "1"; env["NO_COLOR"] = "1"; env["GH_NO_UPDATE_NOTIFIER"] = "1"
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:" + (env["PATH"] ?? "")
        p.environment = env
        let out = Pipe(), err = Pipe(), inp = Pipe()
        p.standardOutput = out; p.standardError = err; p.standardInput = inp
        var o = Data(), e = Data()
        let group = DispatchGroup()
        group.enter(); DispatchQueue.global().async { o = out.fileHandleForReading.readDataToEndOfFile(); group.leave() }
        group.enter(); DispatchQueue.global().async { e = err.fileHandleForReading.readDataToEndOfFile(); group.leave() }
        do { try p.run() } catch { return Result(code: 126, out: "", err: "could not run gh: \(error.localizedDescription)") }
        if let stdin { inp.fileHandleForWriting.write(Data(stdin.utf8)) }
        try? inp.fileHandleForWriting.close()
        let done = DispatchSemaphore(value: 0)
        p.terminationHandler = { _ in done.signal() }
        if done.wait(timeout: .now() + timeout) == .timedOut {
            p.terminate()
            _ = group.wait(timeout: .now() + 2)
            return Result(code: 124, out: "", err: "gh timed out after \(Int(timeout)) s")
        }
        _ = group.wait(timeout: .now() + 2)
        return Result(code: p.terminationStatus, out: String(data: o, encoding: .utf8) ?? "",
                      err: String(String(data: e, encoding: .utf8) ?? "").trimmingCharacters(in: .whitespacesAndNewlines).prefix(300).description)
    }

    /// The signed-in user's token, or nil. The caller keeps it in memory only.
    static func token() -> String? {
        let r = run(["auth", "token"], timeout: 5)
        let t = r.out.trimmingCharacters(in: .whitespacesAndNewlines)
        return r.ok && !t.isEmpty && !t.contains(" ") ? t : nil
    }
}

final class GitHubSource {
    var onChange: (() -> Void)?

    private(set) var islands: [String: IslandFile] = [:]     // by Switchboard handle
    private(set) var prs: [String: [PullRef]] = [:]          // by Switchboard handle
    private(set) var tokenChecked = false
    private(set) var lastIslandRefreshAt: Date?, lastPRRefreshAt: Date?
    private(set) var nextIslandRefreshAt: Date?, nextPRRefreshAt: Date?
    private(set) var warnings: [String] = []
    private var errors: [(Date, String)] = []
    private var rate: [String: (remaining: Int, reset: Date)] = [:]
    private var token: String?
    var hasToken: Bool { token != nil }

    private var visible = false
    private var timer: Timer?
    private var islandAttemptAt: Date?, prAttemptAt: Date?
    private var busyIslands = false, busyPRs = false
    private var prRound: [String] = []   // handles whose ships this round has not read yet
    private var listingETag: String?, fileMeta: [String: [String: String]] = [:], cachedRef: String?
    private var searchCache: [String: (etag: String, items: [PullRef])] = [:]
    private let session: URLSession

    static let islandEvery: TimeInterval = 600, prEvery: TimeInterval = 300

    var ref: String {
        let r = UserDefaults.standard.string(forKey: "IslandsRef")?.trimmingCharacters(in: .whitespaces) ?? ""
        return r.isEmpty ? "main" : r
    }

    private let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent(Bundle.main.bundleIdentifier ?? "com.matthxie.switchboard-city").appendingPathComponent("islands")
    }()

    init() {
        let c = URLSessionConfiguration.ephemeral
        c.urlCache = URLCache(memoryCapacity: 256 * 1024, diskCapacity: 0)
        c.requestCachePolicy = .reloadIgnoringLocalCacheData   // revalidation is ours (ETags), so a 304 reaches us
        c.timeoutIntervalForRequest = 20
        c.httpMaximumConnectionsPerHost = 2
        session = URLSession(configuration: c, delegate: nil, delegateQueue: .main)
    }

    /// Launch: the disk cache at once, then the token and one island refresh, whatever the window does.
    func start() {
        loadCache()
        DispatchQueue.global(qos: .utility).async {
            let t = GhCLI.token()
            // The launch island read waits for the token (a few ms), so it counts against the user's limit, not the IP's.
            DispatchQueue.main.async { self.token = t; self.tokenChecked = true; self.refreshIslands(); self.onChange?() }
        }
    }

    func setVisible(_ on: Bool) {
        guard on != visible else { return }
        visible = on
        reschedule()
    }

    // MARK: schedule

    private func reschedule() {
        timer?.invalidate(); timer = nil
        guard visible else { nextIslandRefreshAt = nil; nextPRRefreshAt = nil; return }
        let now = Date()
        nextIslandRefreshAt = max(now, (islandAttemptAt ?? .distantPast).addingTimeInterval(Self.islandEvery))
        nextPRRefreshAt = token == nil ? nil : max(now, (prAttemptAt ?? .distantPast).addingTimeInterval(Self.prEvery))
        let due = [nextIslandRefreshAt, nextPRRefreshAt].compactMap { $0 }.min()!
        let wait = max(1, due.timeIntervalSince(now))
        let t = Timer(timeInterval: wait, repeats: false) { [weak self] _ in self?.fire() }
        t.tolerance = min(30, wait * 0.1)
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }

    private func fire() {
        guard visible else { return }
        let now = Date()
        if let n = nextIslandRefreshAt, n <= now { refreshIslands() }
        if let n = nextPRRefreshAt, n <= now { refreshPRs() }
        reschedule()
    }

    // MARK: island files

    private func loadCache() {
        let fm = FileManager.default
        try? fm.createDirectory(at: cacheDir, withIntermediateDirectories: true)
        if let d = try? Data(contentsOf: cacheDir.appendingPathComponent(".index.json")),
           let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            cachedRef = o["ref"] as? String
            listingETag = o["etag"] as? String
            fileMeta = o["files"] as? [String: [String: String]] ?? [:]
        }
        guard cachedRef == ref else { listingETag = nil; fileMeta = [:]; return }
        var found: [String: IslandFile] = [:], w: [String] = []
        for name in (try? fm.contentsOfDirectory(atPath: cacheDir.path)) ?? [] where name.hasSuffix(".json") && !name.hasPrefix(".") {
            if let d = try? Data(contentsOf: cacheDir.appendingPathComponent(name)), let f = IslandRules.parse(d, file: name, warn: { w.append($0) }) {
                found[f.handle] = f
            }
        }
        islands = found; warnings = w
    }

    private func saveIndex() {
        let o: [String: Any] = ["ref": ref, "etag": listingETag as Any, "files": fileMeta]
        if let d = try? JSONSerialization.data(withJSONObject: o.filter { !($0.value is NSNull) }, options: [.sortedKeys]) {
            try? d.write(to: cacheDir.appendingPathComponent(".index.json"), options: .atomic)
        }
    }

    func refreshIslands() {
        guard !busyIslands else { return }
        busyIslands = true
        islandAttemptAt = Date()
        let ref = self.ref
        if ref != cachedRef { listingETag = nil; fileMeta = [:]; cachedRef = ref }
        var req = request("https://api.github.com/repos/\(islandsRepo)/contents/islands?ref=\(Self.enc(ref))")
        if let e = listingETag { req.setValue(e, forHTTPHeaderField: "If-None-Match") }
        get(req) { [self] code, data, etag in
            switch code {
            case 304:
                finishIslands(ok: true)
            case 404:   // no islands folder on this ref yet
                listingETag = nil
                apply(listing: [], etag: nil)
            case 200:
                guard let arr = (try? JSONSerialization.jsonObject(with: data ?? Data())) as? [[String: Any]] else {
                    error("islands listing: not a JSON array"); return finishIslands(ok: false)
                }
                apply(listing: arr, etag: etag)
            default:
                error("islands listing: \(code == 0 ? "network error" : "HTTP \(code)")"); finishIslands(ok: false)
            }
        }
    }

    private func apply(listing: [[String: Any]], etag: String?) {
        let files = listing.filter { ($0["type"] as? String) == "file" && ($0["name"] as? String)?.hasSuffix(".json") == true }
        var w: [String] = [], next: [String: IslandFile] = [:], meta: [String: [String: String]] = [:]
        let group = DispatchGroup()
        for f in files {
            guard let name = f["name"] as? String, let sha = f["sha"] as? String else { continue }
            let stem = (name as NSString).deletingPathExtension
            guard IslandRules.validHandle(stem) else { w.append("\(name): file name is not a valid handle; skipped"); continue }
            let local = cacheDir.appendingPathComponent(name)
            if fileMeta[name]?["sha"] == sha, let d = try? Data(contentsOf: local) {
                meta[name] = fileMeta[name]
                if let island = IslandRules.parse(d, file: name, warn: { w.append($0) }) { next[island.handle] = island }
                continue
            }
            let raw = (f["download_url"] as? String) ?? "https://raw.githubusercontent.com/\(islandsRepo)/\(Self.enc(ref))/islands/\(name)"
            var req = request(raw)
            if let e = fileMeta[name]?["etag"], FileManager.default.fileExists(atPath: local.path) { req.setValue(e, forHTTPHeaderField: "If-None-Match") }
            group.enter()
            get(req) { code, data, etag in
                defer { group.leave() }
                var body: Data?
                if code == 304 { body = try? Data(contentsOf: local) } else if code == 200 { body = data }
                guard let body, body.count <= 64 * 1024 else {
                    w.append("\(name): \(code == 200 ? "larger than 64 KB" : "fetch failed (HTTP \(code))"); skipped"); return
                }
                guard let island = IslandRules.parse(body, file: name, warn: { w.append($0) }) else { try? FileManager.default.removeItem(at: local); return }
                try? body.write(to: local, options: .atomic)
                next[island.handle] = island
                meta[name] = ["sha": sha, "etag": etag ?? ""]
            }
        }
        group.notify(queue: .main) { [self] in
            let keep = Set(meta.keys)
            for name in (try? FileManager.default.contentsOfDirectory(atPath: cacheDir.path)) ?? []
            where name.hasSuffix(".json") && !name.hasPrefix(".") && !keep.contains(name) {
                try? FileManager.default.removeItem(at: cacheDir.appendingPathComponent(name))
            }
            fileMeta = meta
            listingETag = etag
            saveIndex()
            warnings = w
            let loginsBefore = Set(islands.values.compactMap(\.github))
            let changed = next != islands
            islands = next
            if Set(next.values.compactMap(\.github)) != loginsBefore { prAttemptAt = nil }   // new islanders: ships soon
            prs = prs.filter { next[$0.key]?.github != nil }
            finishIslands(ok: true)
            if changed { onChange?() }
        }
    }

    private func finishIslands(ok: Bool) {
        busyIslands = false
        if ok { lastIslandRefreshAt = Date() }
        reschedule()
    }

    // MARK: pull requests (ships)

    /// One round reads every islander's ships, one person at a time. A round that stops part way (the window went hidden,
    /// a search failed) keeps the people it has not read yet and goes on with them next time, so the islanders late in
    /// the order are not left without ships; a hidden window resumes the round as soon as it shows again.
    func refreshPRs() {
        guard !busyPRs, visible, token != nil else { return }
        busyPRs = true
        prAttemptAt = Date()
        let people = islands.values.compactMap { i in i.github.map { (i.handle, $0) } }.sorted { $0.0 < $1.0 }
        let login = Dictionary(people, uniquingKeysWith: { a, _ in a })
        prRound = prRound.filter { login[$0] != nil }
        if prRound.isEmpty { prRound = people.map(\.0) }
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = "yyyy-MM-dd"
        let since = f.string(from: Date().addingTimeInterval(-30 * 86_400))
        var next = prs
        func finish(_ failed: Bool) {
            busyPRs = false
            if prRound.isEmpty { lastPRRefreshAt = Date() }
            else if !failed && !visible { prAttemptAt = nil }   // hidden part way: go on as soon as the window shows
            let changed = next != prs
            prs = next.filter { islands[$0.key]?.github != nil }
            reschedule()
            if changed { onChange?() }
        }
        func step() {
            guard let handle = prRound.first, let login = login[handle] else { return finish(false) }
            guard visible else { return finish(false) }
            search("is:pr author:\(login) is:open") { [self] open in
                guard let open else { return finish(true) }
                search("is:pr author:\(login) is:merged merged:>=\(since)") { [self] merged in
                    guard let merged else { return finish(true) }
                    next[handle] = Array((open + merged).prefix(20))
                    if prRound.first == handle { prRound.removeFirst() }
                    step()
                }
            }
        }
        step()
    }

    /// One search page (20), conditional. nil on a failure (the old ships stay).
    private func search(_ q: String, _ done: @escaping ([PullRef]?) -> Void) {
        if let r = rate["search"], r.remaining == 0, r.reset > Date() {
            error("search rate limit reached; next try after \(ISO8601DateFormatter().string(from: r.reset))"); return done(nil)
        }
        var req = request("https://api.github.com/search/issues?q=\(Self.enc(q))&per_page=20&sort=updated&order=desc")
        let cached = searchCache[q]
        if let cached { req.setValue(cached.etag, forHTTPHeaderField: "If-None-Match") }
        get(req) { [self] code, data, etag in
            if code == 304, let cached { return done(cached.items) }
            guard code == 200, let o = (try? JSONSerialization.jsonObject(with: data ?? Data())) as? [String: Any],
                  let items = o["items"] as? [[String: Any]] else {
                error("pull request search: \(code == 0 ? "network error" : "HTTP \(code)")"); return done(nil)
            }
            let refs: [PullRef] = items.compactMap { it in
                guard let n = it["number"] as? Int, let repoURL = it["repository_url"] as? String else { return nil }
                let repo = repoURL.components(separatedBy: "/repos/").last ?? repoURL
                let merged = ((it["pull_request"] as? [String: Any])?["merged_at"] as? String) != nil
                let state = (it["state"] as? String) == "open" ? "open" : merged ? "merged" : nil
                return state.map { PullRef(repo: repo, number: n, title: it["title"] as? String ?? "", state: $0) }
            }
            if let etag { searchCache[q] = (etag, refs) }
            done(refs)
        }
    }

    // MARK: http

    private func request(_ url: String) -> URLRequest {
        var r = URLRequest(url: URL(string: url)!)
        r.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        r.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        r.setValue("SwitchboardCity/\(Updates.current)", forHTTPHeaderField: "User-Agent")
        if let token, let host = r.url?.host, host == "api.github.com" || host == "raw.githubusercontent.com" {
            r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return r
    }

    /// code 0: no answer. Runs `done` on the main queue.
    private func get(_ req: URLRequest, _ done: @escaping (Int, Data?, String?) -> Void) {
        session.dataTask(with: req) { [weak self] data, resp, _ in
            let http = resp as? HTTPURLResponse
            if let http, let res = http.value(forHTTPHeaderField: "x-ratelimit-resource"),
               let rem = http.value(forHTTPHeaderField: "x-ratelimit-remaining").flatMap(Int.init),
               let reset = http.value(forHTTPHeaderField: "x-ratelimit-reset").flatMap(Double.init) {
                self?.rate[res] = (rem, Date(timeIntervalSince1970: reset))
            }
            done(http?.statusCode ?? 0, data, http?.value(forHTTPHeaderField: "ETag"))
        }.resume()
    }

    private func error(_ msg: String) {
        errors.append((Date(), msg))
        if errors.count > 5 { errors.removeFirst(errors.count - 5) }
    }

    static func enc(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")) ?? s
    }

    // MARK: what the page and scity get

    var drawnIslands: [String: [String: String]] { islands.mapValues(\.drawn) }
    /// What the page gets per engineer: the PR number (the adapter draws it on the hull) and the state. Repo names and
    /// titles stay in the app.
    var drawnPRs: [String: [[String: Any]]] {
        prs.mapValues { list in
            var seen = Set<Int>()
            return list.map { p in
                let id = seen.insert(p.number).inserted ? p.number : p.hashedNumber
                return ["id": id, "state": p.state]
            }
        }
    }

    func state() -> [String: Any] {
        let iso = ISO8601DateFormatter()
        let t = { (d: Date?) -> Any in d.map(iso.string(from:)) as Any }
        return [
            "tokenPresent": token != nil, "tokenChecked": tokenChecked, "ghFound": GhCLI.path != nil, "ref": ref,
            "visible": visible, "islands": islands.count, "islandsWithGithub": islands.values.filter { $0.github != nil }.count,
            "ships": prs.values.reduce(0) { $0 + $1.count },
            "lastIslandRefreshAt": t(lastIslandRefreshAt), "lastPRRefreshAt": t(lastPRRefreshAt),
            "nextIslandRefreshAt": t(nextIslandRefreshAt), "nextPRRefreshAt": t(nextPRRefreshAt),
            "busy": ["islands": busyIslands, "prs": busyPRs], "prRoundLeft": prRound.count,
            "rateLimit": rate.mapValues { ["remaining": $0.remaining, "reset": iso.string(from: $0.reset)] },
            "errors": errors.map { ["at": iso.string(from: $0.0), "error": $0.1] },
            "warnings": warnings,
            "cacheDir": cacheDir.path,
        ]
    }
}
