# Switchboard City (macOS app)

A native viewer of the live Switchboard roster as the village: each engineer on an island, each session a villager.
Swift and AppKit with one WKWebView that loads this package's ES modules from the app bundle (`sbcity://` scheme). No
Node, no local server.

## What it reads

| Source | What | When | Kept |
|---|---|---|---|
| Switchboard daemon socket (`~/.switchboard/agent.sock`) | roster, pending exchanges | every 15 s while the window is on screen, every 60 s otherwise (menu-bar count) | memory |
| `islands/<handle>.json` in `matthxie/switchboard-city` (ref `main`; `defaults write com.matthxie.switchboard-city IslandsRef <branch>`) | island name, world, GitHub login | once at launch, then at most every 10 min while the window is on screen | `~/Library/Caches/com.matthxie.switchboard-city/islands/` (public files only) |
| GitHub search (open PRs, PRs merged in the last 30 days, 20 per person) | the ships | every 5 min while the window is on screen; never while hidden | memory |

All GitHub requests are conditional (ETag). The GitHub token comes from `gh auth token` once at launch and stays in
memory. Without it there are no ships, and the status line says `Ships off: sign in with gh auth login`.

The page gets only what it draws: session handles, statuses and heartbeats; island names and worlds; and per engineer
a list of `{ id, state }` ships (the id is a hash). Summaries, branches, repos and pull request titles stay in the app.
The detail strip under the village shows them for the selected villager or island.

"On screen" means the window is open, not minimised, not covered, and the screen is not locked or asleep. A closed
window releases the web view and its WebContent process.

## Cost

The village draws at 4 fps while its window is the key window, and only on a change (a roster poll, a click) while it
shows behind another app's window. After 30 s off screen the page drops its render caches; after 10 minutes off screen
the web view goes, as on close, and loads again when the window shows. The page uses the package's `memory: 'low'`
budgets and CPU-backed canvases, at 1 canvas pixel per point. Settings (`defaults write com.matthxie.switchboard-city
<key> <value>`):

| Key | Default | What |
|---|---|---|
| `FPS` | 4 | frame rate while the window is key |
| `FPSBackground` | 0 | frame rate while the window shows but is not key (at most `FPS`); 0: draw on a change only |
| `ReleaseAfterS` | 30 | seconds off screen before the page drops its render caches |
| `UnloadAfterS` | 600 | seconds off screen before the web view goes |
| `PixelScale` | 1 | canvas pixels per point |

Measured on Apple Silicon (74 sessions, window 1103x780; footprint, the memory the system charges): app 27 MB, WebContent
about 210-230 MB, WebKit GPU process about 120 MB while it animates and 13 MB while it does not. CPU: about 7.5% in
total while key at 4 fps, 0.1% behind another app, 0% hidden. A 720x460 window costs about 50 MB less. A blank page in
the same web view costs about 87 MB in total: that is the floor of this stack.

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

`build/SwitchboardCity.app/Contents/MacOS/scity` talks to the running app over an owner-only Unix socket. It never uses
screen capture.

```sh
scity state                     # roster source and poll timing, render loop, github block (token present, refresh times, rate limits, errors), RSS and CPU
scity scene                     # what is drawn: islands (label, world, ships), villagers, labels, badges, camera
scity png /tmp/v.png            # the village's pixels, from the web view
scity do select <id>            # select a villager; the reply has the detail strip
scity do zoom 0.5 | camera x,y | reload | show | hide | minimize | deminimize
scity do edit-island name=<n> world=<id> [--dry-run]   # --dry-run: the planned gh calls and the JSON, no writes
scity fixture <file.json> | --live
```
