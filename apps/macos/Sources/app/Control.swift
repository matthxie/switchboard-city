// The inspection socket for `scity` (Contents/MacOS/scity): a Unix socket, owner only (0600 in a 0700 folder), no TCP.
// One JSON request line in, one JSON reply line out, then the connection closes. The listener is a dispatch read source,
// so it costs nothing until a command arrives.
import Foundation
import Darwin

enum ControlPaths {
    static var dir: String { NSHomeDirectory() + "/Library/Application Support/SwitchboardCity" }
    static var socket: String { dir + "/control.sock" }
}

final class ControlServer {
    typealias Handler = (_ request: [String: Any], _ reply: @escaping ([String: Any]) -> Void) -> Void
    private var fd: Int32 = -1
    private var source: DispatchSourceRead?
    private let handler: Handler

    init(handler: @escaping Handler) { self.handler = handler }

    func start() {
        let fm = FileManager.default
        try? fm.createDirectory(atPath: ControlPaths.dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        chmod(ControlPaths.dir, 0o700)
        unlink(ControlPaths.socket)
        fd = socket(AF_UNIX, SOCK_STREAM, 0)
        guard fd >= 0, var addr = Self.address(ControlPaths.socket) else { return }
        let old = umask(0o077)
        let ok = withUnsafePointer(to: &addr) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(fd, $0, socklen_t(MemoryLayout<sockaddr_un>.size)) } }
        umask(old)
        guard ok == 0, listen(fd, 4) == 0 else { close(fd); fd = -1; return }
        chmod(ControlPaths.socket, 0o600)
        _ = fcntl(fd, F_SETFL, fcntl(fd, F_GETFL) | O_NONBLOCK)
        let src = DispatchSource.makeReadSource(fileDescriptor: fd, queue: .main)
        src.setEventHandler { [weak self] in self?.accept() }
        src.resume()
        source = src
    }

    func stop() {
        source?.cancel(); source = nil
        if fd >= 0 { close(fd); fd = -1 }
        unlink(ControlPaths.socket)
    }

    private func accept() {
        let c = Darwin.accept(fd, nil, nil)
        guard c >= 0 else { return }
        // Only this user's processes: the socket is 0600, and the peer's uid must match.
        var uid: uid_t = 0, gid: gid_t = 0
        guard getpeereid(c, &uid, &gid) == 0, uid == getuid() else { close(c); return }
        _ = fcntl(c, F_SETFL, fcntl(c, F_GETFL) & ~O_NONBLOCK)   // accept() inherits the listener's O_NONBLOCK
        var one: Int32 = 1
        setsockopt(c, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
        var tv = timeval(tv_sec: 5, tv_usec: 0)
        setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
        // Read the request off the main thread, so a slow client never stalls the app; run the command on main.
        DispatchQueue.global(qos: .utility).async { [handler] in
            var line = Data(), buf = [UInt8](repeating: 0, count: 65_536)
            while line.count < 16 << 20 {
                let n = read(c, &buf, buf.count)
                if n <= 0 { break }
                line.append(buf, count: n)
                if buf[..<n].contains(10) { break }
            }
            guard let req = try? JSONSerialization.jsonObject(with: line) as? [String: Any] else {
                Self.send(c, ["ok": false, "error": "bad request: send one JSON object per line"])
                return
            }
            DispatchQueue.main.async { handler(req) { reply in DispatchQueue.global(qos: .utility).async { Self.send(c, reply) } } }
        }
    }

    private static func send(_ c: Int32, _ obj: [String: Any]) {
        var data = (try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])) ?? Data("{\"ok\":false}".utf8)
        data.append(10)
        data.withUnsafeBytes { p in
            var off = 0
            while off < p.count { let n = write(c, p.baseAddress! + off, p.count - off); if n <= 0 { break }; off += n }
        }
        close(c)
    }

    static func address(_ path: String) -> sockaddr_un? {
        var addr = sockaddr_un()
        addr.sun_family = sa_family_t(AF_UNIX)
        let bytes = Array(path.utf8)
        guard bytes.count < MemoryLayout.size(ofValue: addr.sun_path) else { return nil }
        withUnsafeMutableBytes(of: &addr.sun_path) { p in p.copyBytes(from: bytes); p[bytes.count] = 0 }
        return addr
    }
}

/// RSS and CPU time of a process (this app or its WebContent process).
enum ProcStats {
    static func usage(_ pid: Int32) -> (rss: UInt64, footprint: UInt64, cpuNs: UInt64)? {
        var info = rusage_info_v4()
        let r = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) } }
        guard r == 0 else { return nil }
        var tb = mach_timebase_info_data_t(); mach_timebase_info(&tb)
        let ns = (info.ri_user_time + info.ri_system_time) * UInt64(tb.numer) / UInt64(tb.denom)
        return (info.ri_resident_size, info.ri_phys_footprint, ns)
    }
}
