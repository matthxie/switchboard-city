// scity: inspect and drive a running Switchboard City app without screen capture.
// Talks to the app over ~/Library/Application Support/SwitchboardCity/control.sock (owner only).
import Foundation

let usage = """
usage: scity <command>
  png <out.png> [--width N]      the village's pixels, from the web view (no Screen Recording permission)
  scene                          JSON of what is drawn: islands (label, world, ships), villagers, labels, badges, camera
  state                          data source, poll timing, render loop, GitHub reads (no token), RSS and CPU
  do select <id>                 select a villager (id: sb:<engineer>:<handle>; see scene)
  do zoom <level>|in|out|fit     set the zoom (e.g. 0.5, 1, 2; the nearest level), step it, or fit the town
  do camera <x>,<y>              centre the camera on a tile
  do motion smooth|balanced|battery   the View menu's Motion: how often the monorail moves (60, 30, ambient fps only)
  do motion <0-60>               that mover rate until the window's focus changes (not saved; for measuring)
  do reload | show | hide        reload the village and the roster; open or close the window
  do edit-island name=<n> world=<id> [--dry-run]
                                 write your islands/<handle>.json and open a PR with your gh (--dry-run: plan only)
  fixture <file.json>            draw a roster fixture ({ sessions, exchanges? }) instead of live data
  fixture --live                 back to live data
"""

func die(_ msg: String, _ code: Int32 = 2) -> Never { FileHandle.standardError.write(Data((msg + "\n").utf8)); exit(code) }
func absolute(_ p: String) -> String {
    let path = (p as NSString).expandingTildeInPath
    return path.hasPrefix("/") ? path : FileManager.default.currentDirectoryPath + "/" + path
}

var args = Array(CommandLine.arguments.dropFirst())
guard let cmd = args.first else { die(usage) }
args.removeFirst()
var req: [String: Any] = ["cmd": cmd]
switch cmd {
case "png":
    guard let out = args.first else { die("usage: scity png <out.png> [--width N]") }
    req["path"] = absolute(out)
    if let i = args.firstIndex(of: "--width"), i + 1 < args.count, let w = Double(args[i + 1]) { req["width"] = w }
case "scene": break
case "state":
    if let i = args.firstIndex(of: "--sample"), i + 1 < args.count, let n = Double(args[i + 1]) { req["sample"] = n }
case "do":
    guard let action = args.first else { die(usage) }
    req["action"] = action
    if args.count > 1 { req["arg"] = args[1]; req["args"] = Array(args.dropFirst()) }
case "fixture":
    guard let f = args.first else { die("usage: scity fixture <file.json> | --live") }
    if f == "--live" { req["live"] = true } else {
        guard let d = FileManager.default.contents(atPath: absolute(f)),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { die("scity: cannot read JSON from \(f)") }
        req["data"] = o
        req["name"] = (f as NSString).lastPathComponent
    }
case "-h", "--help", "help": print(usage); exit(0)
default: die(usage)
}

let path = NSHomeDirectory() + "/Library/Application Support/SwitchboardCity/control.sock"
let fd = socket(AF_UNIX, SOCK_STREAM, 0)
var addr = sockaddr_un()
addr.sun_family = sa_family_t(AF_UNIX)
let bytes = Array(path.utf8)
guard fd >= 0, bytes.count < MemoryLayout.size(ofValue: addr.sun_path) else { die("scity: socket error", 1) }
withUnsafeMutableBytes(of: &addr.sun_path) { p in p.copyBytes(from: bytes); p[bytes.count] = 0 }
let connected = withUnsafePointer(to: &addr) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, socklen_t(MemoryLayout<sockaddr_un>.size)) } }
guard connected == 0 else { die("scity: Switchboard City is not running (no \(path)). Open the app first.", 1) }
var tv = timeval(tv_sec: (req["action"] as? String) == "edit-island" ? 180 : 30, tv_usec: 0)
tv.tv_sec = 150
setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
var data = try! JSONSerialization.data(withJSONObject: req)
data.append(10)
_ = data.withUnsafeBytes { write(fd, $0.baseAddress, $0.count) }
var out = Data(), buf = [UInt8](repeating: 0, count: 65_536)
while true { let n = read(fd, &buf, buf.count); if n <= 0 { break }; out.append(buf, count: n) }
close(fd)
guard let obj = try? JSONSerialization.jsonObject(with: out) as? [String: Any] else { die("scity: no answer from the app", 1) }
if cmd == "png", let b64 = obj["png"] as? String, let png = Data(base64Encoded: b64), let path = req["path"] as? String {
    do { try png.write(to: URL(fileURLWithPath: path)) } catch { die("scity: cannot write \(path): \(error.localizedDescription)", 1) }
    print("{\"ok\": true, \"path\": \"\(path)\", \"bytes\": \(png.count)}")
    exit(0)
}
let payload: Any = (obj["scene"] ?? obj)
let pretty = try! JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
FileHandle.standardOutput.write(pretty); print()
exit(obj["ok"] as? Bool == true ? 0 : 1)
