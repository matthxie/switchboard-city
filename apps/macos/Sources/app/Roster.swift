// Reads the Switchboard roster and pending exchanges from the local Switchboard daemon, read only.
//
// The daemon (switchboardd) serves an unprivileged Unix socket, `$SWITCHBOARD_HOME/agent.sock` (default ~/.switchboard),
// that the Switchboard MCP server uses. GET /roster and GET /inbox on it are signed hub reads the daemon makes with the
// device key it keeps in the Keychain, so this app never sees a token or key. The app only sends GET requests.
// Session summaries stay in memory: nothing here writes to disk or logs.
import Foundation

struct Session: Equatable {
    let id: String            // sb:<engineer>:<handle>, the adapter's agent id
    let engineer: String
    let handle: String
    let status: String
    let beatMin: Int          // lastHeartbeat in whole minutes, so a heartbeat alone does not redraw the village
    let branch: String
    let repo: String
    let summary: String
    /// The fields the village draws (the adapter's input). Summary, branch and repo stay in the app.
    var drawn: [String: Any] { ["id": id, "e": engineer, "h": handle, "s": status, "b": beatMin * 60_000] }
    func sameDrawn(_ o: Session) -> Bool { engineer == o.engineer && handle == o.handle && status == o.status && beatMin == o.beatMin }
}

struct Exchange: Equatable { let id: String; let from: String; let to: String }

enum RosterState: Equatable {
    case starting
    case ok
    case notInstalled            // no Switchboard config on this Mac
    case daemonDown              // config, but the daemon's socket does not answer
    case signIn(String)          // 401/403 from the hub through the daemon
    case unreachable(String)     // offline, hub or daemon error: keep the last roster and retry
}

struct RosterResult {
    var state: RosterState
    var sessions: [Session] = []
    var exchanges: [Exchange] = []
    var me: String? = nil
    var needsMe = 0
}

final class RosterSource {
    let home: String
    private let queue = DispatchQueue(label: "roster", qos: .utility)
    private(set) var me: String?

    init() {
        let env = ProcessInfo.processInfo.environment["SWITCHBOARD_HOME"]?.trimmingCharacters(in: .whitespaces)
        home = (env?.isEmpty == false ? env! : NSHomeDirectory() + "/.switchboard")
    }

    func fetch(_ done: @escaping (RosterResult) -> Void) {
        queue.async { [self] in
            let r = load()
            DispatchQueue.main.async { done(r) }
        }
    }

    private func load() -> RosterResult {
        let fm = FileManager.default
        if !fm.fileExists(atPath: home + "/config.json") { return RosterResult(state: .notInstalled) }
        let sock = home + "/agent.sock"
        do {
            if me == nil, let (code, data) = try? UnixHTTP.get(sock, "/health"), code == 200,
               let h = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                me = h["engineerHandle"] as? String
            }
            let (code, data) = try UnixHTTP.get(sock, "/roster?includeSelf=true")
            if code != 200 { return RosterResult(state: errorState(code, data)) }
            guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let raw = obj["sessions"] as? [[String: Any]] else {
                return RosterResult(state: .unreachable("The daemon sent a roster this app cannot read."))
            }
            let sessions = Self.sessions(raw)
            var exchanges: [Exchange] = [], pendingIds = Set<String>(), untargeted = 0
            if let (icode, idata) = try? UnixHTTP.get(sock, "/inbox"), icode == 200,
               let inbox = try? JSONSerialization.jsonObject(with: idata) as? [String: Any] {
                for key in ["pendingInbound", "awaitingReceiverOk", "unassignedForEngineer"] {
                    for x in inbox[key] as? [[String: Any]] ?? [] {
                        guard let id = x["id"] as? String, pendingIds.insert(id).inserted else { continue }
                        let fe = x["fromEngineerHandle"] as? String, fh = x["fromSessionHandle"] as? String
                        let te = x["toEngineerHandle"] as? String, th = x["toSessionHandle"] as? String
                        if let fe, let fh, let te, let th {
                            exchanges.append(Exchange(id: id, from: "\(fe):\(fh)", to: "\(te):\(th)"))
                        } else { untargeted += 1 }
                    }
                }
            }
            // Sessions that need me: my needs_human sessions and my sessions with a pending message, plus messages to me
            // that name no session.
            var needs = Set<String>()
            if let me {
                for s in sessions where s.engineer == me && s.status == "needs_human" { needs.insert(s.id) }
                for x in exchanges where x.to.hasPrefix(me + ":") { needs.insert("sb:" + x.to) }
            }
            return RosterResult(state: .ok, sessions: sessions, exchanges: exchanges, me: me, needsMe: needs.count + untargeted)
        } catch UnixHTTP.Failure.connect {
            me = nil
            return RosterResult(state: .daemonDown)
        } catch {
            return RosterResult(state: .unreachable("No answer from the Switchboard daemon."))
        }
    }

    static func sessions(_ raw: [[String: Any]]) -> [Session] {
        var seen = Set<String>(), out: [Session] = []
        for s in raw {
            guard let e = s["engineerHandle"] as? String, !e.isEmpty, let h = s["handle"] as? String, !h.isEmpty else { continue }
            let id = "sb:\(e):\(h)"
            if !seen.insert(id).inserted { continue }   // the adapter throws on a duplicate
            out.append(Session(id: id, engineer: e, handle: h, status: s["status"] as? String ?? "idle",
                               beatMin: minutes(s["lastHeartbeat"]), branch: s["branch"] as? String ?? "",
                               repo: s["repo"] as? String ?? "", summary: s["summary"] as? String ?? ""))
        }
        return out
    }

    /// A fixture in the adapter's input shape ({ sessions, exchanges? }; adapters/switchboard/README.md), for repeatable
    /// checks (`scity fixture`). The CLI reads the file and sends its contents: the app never opens a path a caller names
    /// (a path under ~/Documents would block the app on a macOS privacy prompt).
    func loadFixture(_ o: [String: Any]) throws -> RosterResult {
        guard let raw = o["sessions"] as? [[String: Any]] else {
            throw NSError(domain: "fixture", code: 1, userInfo: [NSLocalizedDescriptionKey: "expected { sessions: [...], exchanges?: [...] }"])
        }
        let sessions = Self.sessions(raw)
        let exchanges = (o["exchanges"] as? [[String: Any]] ?? []).enumerated().compactMap { i, x -> Exchange? in
            guard let f = x["from"] as? String, let t = x["to"] as? String else { return nil }
            return Exchange(id: x["id"] as? String ?? "x\(i)", from: f, to: t)
        }
        let needs = sessions.filter { $0.status == "needs_human" && $0.engineer == me }.count
        return RosterResult(state: .ok, sessions: sessions, exchanges: exchanges, me: me, needsMe: needs)
    }

    private func errorState(_ code: Int, _ data: Data) -> RosterState {
        let body = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        let c = body?["code"] as? String ?? ""
        if code == 401 || code == 403 { return .signIn(c.isEmpty ? "HTTP \(code)" : c) }
        return .unreachable(code >= 500 ? "Switchboard hub or network error (HTTP \(code)\(c.isEmpty ? "" : ", \(c)"))." : "HTTP \(code).")
    }

    private static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
    private static let isoPlain = ISO8601DateFormatter()
    static func minutes(_ v: Any?) -> Int {
        if let n = v as? Double { return Int(n / 60_000) }
        if let s = v as? String, let d = iso.date(from: s) ?? isoPlain.date(from: s) { return Int(d.timeIntervalSince1970 / 60) }
        return 0
    }
}

/// A minimal HTTP/1.1 GET over a Unix socket (URLSession has no Unix socket transport). Blocking; run it off the main thread.
enum UnixHTTP {
    enum Failure: Error { case connect, io, parse }

    static func get(_ path: String, _ target: String, timeout: Int = 15) throws -> (Int, Data) {
        let fd = socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0 else { throw Failure.connect }
        defer { close(fd) }
        var tv = timeval(tv_sec: timeout, tv_usec: 0), one: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
        setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
        var addr = sockaddr_un()
        addr.sun_family = sa_family_t(AF_UNIX)
        let bytes = Array(path.utf8)
        guard bytes.count < MemoryLayout.size(ofValue: addr.sun_path) else { throw Failure.connect }
        withUnsafeMutableBytes(of: &addr.sun_path) { p in
            p.copyBytes(from: bytes)
            p[bytes.count] = 0
        }
        let len = socklen_t(MemoryLayout<sockaddr_un>.size)
        let ok = withUnsafePointer(to: &addr) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, len) } }
        guard ok == 0 else { throw Failure.connect }
        let req = Array("GET \(target) HTTP/1.1\r\nHost: localhost\r\nAccept: application/json\r\nConnection: close\r\n\r\n".utf8)
        var sent = 0
        while sent < req.count {
            let n = req[sent...].withUnsafeBytes { write(fd, $0.baseAddress, $0.count) }
            guard n > 0 else { throw Failure.io }
            sent += n
        }
        var out = Data(), buf = [UInt8](repeating: 0, count: 16_384)
        while true {
            let n = read(fd, &buf, buf.count)
            if n == 0 { break }
            guard n > 0 else { throw Failure.io }
            out.append(buf, count: n)
            if out.count > 8 << 20 { throw Failure.io }
        }
        guard let split = out.range(of: Data("\r\n\r\n".utf8)),
              let head = String(data: out[..<split.lowerBound], encoding: .utf8) else { throw Failure.parse }
        let lines = head.components(separatedBy: "\r\n")
        let parts = lines.first?.split(separator: " ") ?? []
        guard parts.count >= 2, let code = Int(parts[1]) else { throw Failure.parse }
        var body = Data(out[split.upperBound...])
        if lines.contains(where: { $0.lowercased().hasPrefix("transfer-encoding:") && $0.lowercased().contains("chunked") }) {
            body = try dechunk(body)
        }
        return (code, body)
    }

    private static func dechunk(_ d: Data) throws -> Data {
        var out = Data(), i = d.startIndex
        let crlf = Data("\r\n".utf8)
        while i < d.endIndex {
            guard let r = d.range(of: crlf, in: i..<d.endIndex),
                  let s = String(data: d[i..<r.lowerBound], encoding: .ascii),
                  let size = Int(s.split(separator: ";")[0].trimmingCharacters(in: .whitespaces), radix: 16) else { throw Failure.parse }
            if size == 0 { break }
            let start = r.upperBound, end = start + size
            guard end <= d.endIndex else { throw Failure.parse }
            out.append(d[start..<end])
            i = end + 2
        }
        return out
    }
}
