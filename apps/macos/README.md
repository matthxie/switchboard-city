# Switchboard City (macOS app)

A native viewer of the live Switchboard roster as the village: each engineer on an island, each session a villager,
each open pull request a ship at its owner's jetty. Swift and AppKit with one WKWebView that loads this package's ES
modules from the app bundle (`sbcity://` scheme). No Node, no local server, no admin rights. Read only: it never
writes to Switchboard and never sends a message.

Needs macOS 13.3 or newer (the page uses import maps, WebKit 16.4) on Apple Silicon or Intel (universal binary), and
the Switchboard client on the same Mac.

## Install

The app is ad-hoc signed, not notarized (there is no paid Apple Developer ID), so macOS Gatekeeper blocks it when the
download carries the quarantine flag. Both one-line installs below avoid that.

Homebrew (main path):

```sh
brew install --cask matthxie/tap/switchboard-city
```

Homebrew sets the quarantine flag on what it installs; the cask removes it after install (`postflight`), so the app
opens without a prompt. Update: `brew upgrade --cask switchboard-city`.

curl (fallback, installs into `~/Applications`, no sudo):

```sh
curl -fsSL https://raw.githubusercontent.com/matthxie/switchboard-city/main/apps/macos/install.sh | sh
```

curl does not set the quarantine flag; the script also clears it as a safety net.

A zip downloaded by hand from [Releases](https://github.com/matthxie/switchboard-city/releases) with a browser carries
the quarantine flag. Then either:

- remove it: `xattr -dr com.apple.quarantine ~/Applications/SwitchboardCity.app` (or wherever you put the app), or
- macOS 15 or newer: open the app once, then System Settings > Privacy & Security > "Open Anyway" (right-click > Open
  no longer bypasses Gatekeeper there), or
- macOS 13 and 14: right-click the app > Open > Open.

Uninstall: `brew uninstall --zap --cask switchboard-city`, or
`curl -fsSL https://raw.githubusercontent.com/matthxie/switchboard-city/main/apps/macos/install.sh | sh -s -- --uninstall`,
or quit the app and delete it, then
`rm -rf ~/Library/Application\ Support/SwitchboardCity ~/Library/Caches/com.matthxie.switchboard-city && defaults delete com.matthxie.switchboard-city`.

Updates: the app menu's "Check for Updates…" reads the latest GitHub Release and links to it. Nothing installs by
itself.

## First run

The app finds the Switchboard client by itself: `~/.switchboard/config.json` and the daemon's socket
`~/.switchboard/agent.sock` (`SWITCHBOARD_HOME` moves both). It needs no token of its own: the daemon signs the hub
reads with the device key it keeps in the Keychain. What a new user sees:

| Situation | The window shows |
|---|---|
| No Switchboard client | "Switchboard is not set up on this Mac" with the install and `switchboard setup` commands; it checks again by itself |
| Client installed, daemon not running | "The Switchboard daemon is not running" with `switchboard doctor` / `switchboard setup`; retries with backoff (15 s doubling to 5 min) |
| Sign-in expired (hub 401/403) | a status line "Switchboard sign-in needed ... Run: switchboard setup"; the last roster stays |
| Offline or hub error | a status line "... Retrying in N s. Showing the last roster." |
| No `gh` sign-in | the village without ships; the status line says `Ships off: sign in with gh auth login` |

The window shows in the Dock by default. "Menu Bar Only (No Dock Icon)" in the app menu hides the Dock icon; the
menu-bar item shows how many sessions need you (your `needs_human` sessions and messages waiting for you). The window
keeps its size and place. Launch at login is off.

Zoom: pinch or scroll on the village zooms smoothly round the pointer and settles on the nearest level (1/16 to 6x);
View > Zoom In (⌘=), Zoom Out (⌘-) and the + and - keys step one level; View > Fit Town (⌥⌘0) or 0 fits the town.

## What it reads

| Source | What | When | Kept |
|---|---|---|---|
| Switchboard daemon socket (`~/.switchboard/agent.sock`) | roster, pending exchanges | every 15 s while the window is on screen, every 60 s otherwise (menu-bar count) | memory |
| `islands/<handle>.json` in `matthxie/switchboard-city` (ref `main`; `defaults write com.matthxie.switchboard-city IslandsRef <branch>`) | island name, world, GitHub login | once at launch, then at most every 10 min while the window is on screen | `~/Library/Caches/com.matthxie.switchboard-city/islands/` (public files only) |
| GitHub search (open PRs, PRs merged in the last 30 days, 20 per person) | the ships | every 5 min while the window is on screen; never while hidden | memory |

All GitHub requests are conditional (ETag). The GitHub token comes from `gh auth token` once at launch and stays in
memory. Without it there are no ships, and the status line says `Ships off: sign in with gh auth login`.

The page gets only what it draws: session handles, statuses and heartbeats; island names and worlds; and per engineer
a list of `{ id, state }` ships (the id is the PR number). Summaries, branches, repos and pull request titles stay in
the app, in memory only.
The detail strip under the village shows them for the selected villager or island.

"On screen" means the window is open, not minimised, not covered, and the screen is not locked or asleep. A closed
window releases the web view and its WebContent process.

## Cost

The village animates at 4 fps while its window is the key window and someone is looking: for 30 s after the last
pointer, wheel or key input, focus, or a roster change that shows (a status, a session, a ship). After that, and while
the window shows behind another app, it draws only on a change. After 30 s off screen the page drops its render
caches; after 10 minutes off screen the web view goes, as on close, and loads again when the window shows. The page
uses the package's `memory: 'low'` budgets and CPU-backed canvases, at 1 canvas pixel per point. Settings
(`defaults write com.matthxie.switchboard-city <key> <value>`):

| Key | Default | What |
|---|---|---|
| `FPS` | 4 | frame rate while the window is key |
| `FPSBackground` | 0 | frame rate while the window shows but is not key (at most `FPS`); 0: draw on a change only |
| `ReleaseAfterS` | 30 | seconds off screen before the page drops its render caches |
| `UnloadAfterS` | 600 | seconds off screen before the web view goes |
| `PixelScale` | 1 | canvas pixels per point |
| `Motion` | `balanced` | View > Motion: how often the movers (the monorail) move while the window is key: `smooth` 60 fps, `balanced` 30 fps, `battery` with the ambient frames only. Between two ambient frames only the rects round the cars are redrawn. Behind another app, idle or hidden, they follow the ambient rate |

Measured on Apple Silicon with `scity state --sample 60` and `footprint` (live roster of 74 sessions on 3 islands,
window 1103x780; footprint is the memory the system charges, RSS counts shared framework pages in each process):

| State | App | WebContent | WebKit GPU | CPU total |
|---|---|---|---|---|
| Key window, animating (4 fps) | 27 MB | 225 MB | 116 MB | about 9.5% |
| Key window, idle (no input for 30 s) | 26 MB | 207 MB | 19 MB | 0.12% |
| Window closed (menu bar only) | 26 MB | (gone) | (gone) | 0.01% |

A blank page in the same web view already costs about 87 MB footprint in total: that is the floor of this stack. A
720x460 window costs about 50 MB less than 1103x780.

## Edit My Island…

The app menu and the menu-bar menu have "Edit My Island…": a name (up to 40 characters) and a world. It writes
`islands/<your Switchboard handle>.json` and opens a pull request with your own `gh`: a branch in the repo if you can
push, otherwise a branch in your fork. Without `gh`, it shows the fix (`brew install gh && gh auth login`) and the JSON
to copy.

## Build

```sh
apps/macos/build.sh --arm64      # Apple Silicon only; without the flag: universal
open apps/macos/build/SwitchboardCity.app
```

Needs the Xcode command line tools. The build stops when swap use is above 30 GB.

## scity (inspection CLI)

`SwitchboardCity.app/Contents/MacOS/scity` talks to the running app over an owner-only Unix socket
(`~/Library/Application Support/SwitchboardCity/control.sock`, 0600). It needs no Screen Recording permission: `png`
takes the pixels from the web view. The app opens no path a caller names: `scity` reads fixtures and writes PNGs
itself. Put it on your PATH:

```sh
ln -s ~/Applications/SwitchboardCity.app/Contents/MacOS/scity ~/.local/bin/scity   # or /Applications/...
```

```sh
scity state [--sample S]        # roster source and poll timing, render loop, github block (token present, refresh times, rate limits, errors), RSS and CPU
scity scene                     # what is drawn: islands (label, world, ships and their berths, a world art kit's movers), villagers, labels, badges, camera
scity png /tmp/v.png [--width N]   # the village's pixels at the current camera, from the web view (drawn first, also when covered)
scity do select <id>            # select a villager; the reply has the detail strip
scity do zoom 0.5 | zoom in | zoom out | zoom fit   # a level (the nearest of 1/16 to 6x), a step, or fit the town
scity do camera x,y | reload | show | hide | minimize | deminimize
scity do motion smooth | balanced | battery   # View > Motion (the monorail's frame rate while the window is key)
scity do edit-island name=<n> world=<id> [--dry-run]   # --dry-run: the planned gh calls and the JSON, no writes
scity fixture <file.json> | --live
```

## Release

`apps/macos/release.sh` builds the universal app and zips it (`build/SwitchboardCity-<version>.zip`); `--publish`
uploads it to the GitHub Release `v<version>` and updates the cask in `matthxie/homebrew-tap`. A pushed `v*` tag also
builds and uploads the zip in CI (`.github/workflows/macos-release.yml`); the cask then needs `release.sh --publish`
or a manual sha256 update.
