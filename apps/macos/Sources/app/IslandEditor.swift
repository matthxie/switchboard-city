// "Edit My Island…": writes the signed-in user's islands/<handle>.json and opens a pull request on the package repo with
// the user's own `gh`. With push access: a branch in the repo. Without: a fork, a branch in the fork, a PR from it.
import AppKit

enum IslandEditor {
    static let fix = "brew install gh && gh auth login"

    struct Draft {
        let handle: String
        var github: String?
        let name: String?
        let world: String?
        let decorJSON: String?

        /// The file, keys in a fixed order (v, handle, github, name, world, decor).
        var json: String {
            func lit(_ s: String) -> String {
                let d = try! JSONSerialization.data(withJSONObject: [s], options: [.withoutEscapingSlashes])
                return String(String(data: d, encoding: .utf8)!.dropFirst().dropLast())
            }
            var lines = ["  \"v\": 1", "  \"handle\": \(lit(handle))", "  \"github\": \(lit(github ?? "<your GitHub login>"))"]
            if let name { lines.append("  \"name\": \(lit(name))") }
            if let world { lines.append("  \"world\": \(lit(world))") }
            if let decorJSON { lines.append("  \"decor\": \(decorJSON)") }
            return "{\n" + lines.joined(separator: ",\n") + "\n}\n"
        }
    }

    enum Outcome {
        case opened(URL)
        case needsGh(String)                    // the file's JSON, for the copyable fallback
        case failed(String)
        case dryRun([String: Any])
    }

    /// The package's rules: handle pattern, name <= 40 characters, world in the village's list.
    static func validate(handle: String?, name: String?, world: String?, worlds: [String]) -> String? {
        guard let handle, IslandRules.validHandle(handle) else {
            return "Your Switchboard handle (\(handle ?? "unknown")) is not known or not valid (a-z, 0-9, -; up to 39). Is Switchboard set up?"
        }
        if let name, name.count > IslandRules.maxName { return "The name has \(name.count) characters; the limit is \(IslandRules.maxName)." }
        if let name, name.trimmingCharacters(in: .whitespaces) != name { return "The name may not start or end with a space." }
        if let world, !worlds.contains(world) { return "Unknown world \"\(world)\". Worlds: \(worlds.joined(separator: ", "))." }
        return nil
    }

    /// Worlds in the bundled package (worlds/index.js, a generated list of imports): the fallback when the page is closed.
    static func bundledWorlds() -> [String] {
        guard let url = Bundle.main.resourceURL?.appendingPathComponent("web/pkg/worlds/index.js"),
              let s = try? String(contentsOf: url, encoding: .utf8) else { return [] }
        let re = try! NSRegularExpression(pattern: #"from '\./([^/']+)/index\.js'"#)
        return re.matches(in: s, range: NSRange(s.startIndex..., in: s)).compactMap { Range($0.range(at: 1), in: s).map { String(s[$0]) } }
    }

    /// Runs off the main thread; `done` runs on the main queue. dryRun runs only the reads (gh api user, the repo's
    /// permissions) and returns the planned writes and the JSON.
    static func submit(_ d: Draft, dryRun: Bool, done: @escaping (Outcome) -> Void) {
        DispatchQueue.global(qos: .userInitiated).async {
            let r = run(d, dryRun: dryRun)
            DispatchQueue.main.async { done(r) }
        }
    }

    private static func run(_ draft: Draft, dryRun: Bool) -> Outcome {
        var d = draft
        var reads: [String] = []
        guard GhCLI.path != nil else { return dryRun ? .dryRun(["gh": "missing", "fix": fix, "json": d.json]) : .needsGh(d.json) }
        reads.append("gh api user --jq .login")
        let user = GhCLI.run(["api", "user", "--jq", ".login"])
        let login = user.out.trimmingCharacters(in: .whitespacesAndNewlines)
        guard user.ok, IslandRules.validLogin(login) else {
            return dryRun ? .dryRun(["gh": "not signed in", "fix": fix, "json": d.json]) : .needsGh(d.json)
        }
        d.github = login
        reads.append("gh api repos/\(islandsRepo) --jq '[.permissions.push, .default_branch] | @tsv'")
        let info = GhCLI.run(["api", "repos/\(islandsRepo)", "--jq", "[.permissions.push, .default_branch] | @tsv"])
        guard info.ok else { return .failed("Could not read \(islandsRepo): \(info.err)") }
        let parts = info.out.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: "\t").map(String.init)
        let canPush = parts.first == "true", base = parts.count > 1 ? parts[1] : "main"

        let stamp: String = { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = "yyyyMMdd-HHmmss"; return f.string(from: Date()) }()
        let branch = "island/\(d.handle)-\(stamp)", path = "islands/\(d.handle).json"
        let content = Data(d.json.utf8).base64EncodedString()
        let message = "Island: \(d.handle)"
        let title = "Island: @\(d.handle)" + (d.name.map { " (\($0))" } ?? "")
        let body = """
        Adds or updates `\(path)` from Switchboard City (Edit My Island…).

        ## Prod change
        none – island data file only; Switchboard City reads it after merge.
        """

        if dryRun {
            let target = canPush ? islandsRepo : "\(login)/switchboard-city"
            var writes: [String] = []
            if !canPush {
                writes.append("gh api -X POST repos/\(islandsRepo)/forks")
                writes.append("gh api -X POST repos/\(target)/merge-upstream -f branch=\(base)")
            }
            writes += [
                "gh api repos/\(islandsRepo)/git/ref/heads/\(base) --jq .object.sha   (read)",
                "gh api -X POST repos/\(target)/git/refs -f ref=refs/heads/\(branch) -f sha=<base sha>",
                "gh api repos/\(target)/contents/\(path)?ref=\(branch) --jq .sha   (read; 404 = new file)",
                "gh api -X PUT repos/\(target)/contents/\(path) -f message='\(message)' -f content=<base64 of json> -f branch=\(branch) [-f sha=<file sha>]",
                "gh pr create --repo \(islandsRepo) --base \(base) --head \(login):\(branch) --title '\(title)' --body <body>",
            ]
            return .dryRun(["login": login, "canPush": canPush, "path": canPush ? "branch in repo" : "fork", "ran": reads,
                            "planned": writes, "json": d.json])
        }

        var target = islandsRepo
        if !canPush {
            let fork = GhCLI.run(["api", "-X", "POST", "repos/\(islandsRepo)/forks", "--jq", ".full_name"])
            let full = fork.out.trimmingCharacters(in: .whitespacesAndNewlines)
            guard fork.ok, !full.isEmpty else { return .failed("Could not fork \(islandsRepo): \(fork.err)") }
            target = full
            for _ in 0..<10 {   // a new fork takes a few seconds to answer
                if GhCLI.run(["api", "repos/\(target)/git/ref/heads/\(base)", "--jq", ".object.sha"]).ok { break }
                Thread.sleep(forTimeInterval: 2)
            }
            _ = GhCLI.run(["api", "-X", "POST", "repos/\(target)/merge-upstream", "-f", "branch=\(base)"])
        }
        let shaR = GhCLI.run(["api", "repos/\(islandsRepo)/git/ref/heads/\(base)", "--jq", ".object.sha"])
        let sha = shaR.out.trimmingCharacters(in: .whitespacesAndNewlines)
        guard shaR.ok, !sha.isEmpty else { return .failed("Could not read \(base): \(shaR.err)") }
        let refR = GhCLI.run(["api", "-X", "POST", "repos/\(target)/git/refs", "-f", "ref=refs/heads/\(branch)", "-f", "sha=\(sha)"])
        guard refR.ok else { return .failed("Could not create the branch \(branch) in \(target): \(refR.err)") }
        let existing = GhCLI.run(["api", "repos/\(target)/contents/\(path)?ref=\(GitHubSource.enc(branch))", "--jq", ".sha"])
        var put = ["api", "-X", "PUT", "repos/\(target)/contents/\(path)", "-f", "message=\(message)", "-f", "content=\(content)", "-f", "branch=\(branch)"]
        let fileSha = existing.out.trimmingCharacters(in: .whitespacesAndNewlines)
        if existing.ok, !fileSha.isEmpty { put += ["-f", "sha=\(fileSha)"] }
        let putR = GhCLI.run(put)
        guard putR.ok else { return .failed("Could not write \(path) on \(branch): \(putR.err)") }
        let head = "\(target.split(separator: "/").first ?? Substring(login)):\(branch)"
        let pr = GhCLI.run(["pr", "create", "--repo", islandsRepo, "--base", base, "--head", head, "--title", title, "--body", body])
        var url = pr.out.split(separator: "\n").map(String.init).last { $0.hasPrefix("https://") }
        if url == nil {   // older gh, or gh pr create wants a git checkout: the REST call does the same
            let api = GhCLI.run(["api", "-X", "POST", "repos/\(islandsRepo)/pulls", "-f", "title=\(title)", "-f", "head=\(head)",
                                 "-f", "base=\(base)", "-f", "body=\(body)", "--jq", ".html_url"])
            url = api.ok ? api.out.trimmingCharacters(in: .whitespacesAndNewlines) : nil
            if url == nil { return .failed("The branch \(branch) is on \(target), but the pull request failed: \(pr.err) / \(api.err)") }
        }
        guard let u = url.flatMap(URL.init(string:)) else { return .failed("No pull request URL from gh.") }
        return .opened(u)
    }

    // MARK: UI

    /// The form: a name field and a world menu. Returns (name, world) or nil on Cancel.
    static func ask(name: String?, world: String?, worlds: [(id: String, name: String)], error: String?) -> (String?, String?)? {
        let a = NSAlert()
        a.messageText = "Edit My Island"
        a.informativeText = error ?? "Your island's sign and look. Saving opens a pull request on \(islandsRepo) with your own GitHub sign-in (gh)."
        if error != nil { a.alertStyle = .warning }
        a.addButton(withTitle: "Open Pull Request"); a.addButton(withTitle: "Cancel")
        let nameField = NSTextField(string: name ?? "")
        nameField.placeholderString = "Island name (up to \(IslandRules.maxName) characters)"
        let pop = NSPopUpButton(frame: .zero, pullsDown: false)
        pop.addItem(withTitle: "Village default")
        pop.lastItem?.representedObject = nil
        for w in worlds {
            pop.addItem(withTitle: w.name == w.id ? w.id : "\(w.name) (\(w.id))")
            pop.lastItem?.representedObject = w.id
            if w.id == world { pop.select(pop.lastItem) }
        }
        let grid = NSGridView(views: [[NSTextField(labelWithString: "Name:"), nameField], [NSTextField(labelWithString: "World:"), pop]])
        grid.column(at: 0).xPlacement = .trailing
        grid.rowSpacing = 8
        grid.frame = NSRect(x: 0, y: 0, width: 320, height: 56)
        nameField.widthAnchor.constraint(equalToConstant: 250).isActive = true
        a.accessoryView = grid
        a.window.initialFirstResponder = nameField
        NSApp.activate(ignoringOtherApps: true)
        guard a.runModal() == .alertFirstButtonReturn else { return nil }
        let n = nameField.stringValue
        return (n.isEmpty ? nil : n, pop.selectedItem?.representedObject as? String)
    }

    /// The fallback without gh: the exact fix and the file, both selectable.
    static func showNeedsGh(handle: String, json: String) {
        let a = NSAlert()
        a.messageText = "GitHub CLI needed"
        a.informativeText = "Switchboard City opens the pull request with your own gh sign-in. Run in Terminal:\n\n\(fix)\n\nThen try again. Or add this file yourself as islands/\(handle).json in a pull request on \(islandsRepo):"
        let scroll = NSScrollView(frame: NSRect(x: 0, y: 0, width: 380, height: 140))
        scroll.hasVerticalScroller = true
        let tv = NSTextView(frame: scroll.bounds)
        tv.isEditable = false; tv.isSelectable = true
        tv.font = .monospacedSystemFont(ofSize: 11, weight: .regular)
        tv.string = json
        tv.autoresizingMask = [.width]
        scroll.documentView = tv
        a.accessoryView = scroll
        a.addButton(withTitle: "Copy JSON"); a.addButton(withTitle: "Close")
        NSApp.activate(ignoringOtherApps: true)
        if a.runModal() == .alertFirstButtonReturn {
            NSPasteboard.general.clearContents(); NSPasteboard.general.setString(json, forType: .string)
        }
    }
}
