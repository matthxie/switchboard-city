# AGENTS.md

Guide for AI coding agents (and people) working in this repo. Humans start with [README.md](README.md).
Contribution rules: [CONTRIBUTING.md](CONTRIBUTING.md).

## What this is

The Agentville village engine as a package: a snapshot of agent sessions in, an isometric pixel-art village out.
Plain ES modules, Canvas2D, no runtime dependencies. Agentville (qin2500/agentville) and Switchboard (a team session roster)
depend on it through a git tag.

## Layout

| Path | Owner | What | Public entry |
|---|---|---|---|
| `contract/` | maintainers | snapshot types, version, validator, upgrade shim | `contract/index.js` |
| `engine/` | maintainers | layout, nav, sim, mod API (pure, no DOM) | `engine/index.js`; worlds: `engine/mod/public.js` (`#agentville/mod`) |
| `render/` | maintainers | Canvas2D renderer; `render/art-classic/` (copied classic art), `render/assets/` (CC0 sheets) | `render/index.js` |
| `host/` | maintainers | `createVillage`, input, camera control, stores | `host/index.js` |
| `worlds/<id>/` | the world's author | worlds and skins (`skin.js`) | `worlds/<id>/index.js` |
| `adapters/<id>/` | the adapter's author | input -> SnapshotView | `adapters/<id>/index.js` |
| `overlays/<id>/` | the overlay's author | drawing hooks | `overlays/<id>/index.js` |
| `fixtures/` | maintainers | frozen snapshots (`fixtures/engine/*.json`), factories | |
| `tools/` | maintainers | tests runner, boundary lint, render, preview, plugin tooling | `tools/README.md` |
| `compat/` | maintainers | backward-compatibility tests with Agentville | `compat/README.md` |
| `demo/`, `docs/` | maintainers | demo page, guides | |
| `islands/` | each engineer (CODEOWNERS per file) | `islands/<handle>.json`: island name, world, GitHub login | `islands/schema.js` |
| `apps/macos/` | @matthxie | native macOS viewer of the live Switchboard roster (Swift, one WKWebView); not in the npm package | `apps/macos/README.md` |

Each area has a README and its tests in `<area>/test/`.

## Layer rules (enforced by `npm run lint:boundary`)

- One way: `contract <- engine <- render <- host`. A layer never imports a plugin, `demo/`, `fixtures/` or `tools/`.
- Across areas, import only the other area's entry file. Never reach into another area's internals.
- Worlds import only `#agentville/mod` and their own files. A world never imports another world: use `extends`.
- Adapters and overlays import only `contract/index.js` and their own files. Plugins never import each other.
- `engine/mod/registry.js` is the only engine file that imports `worlds/index.js`.
- Worlds, adapters and overlays are deterministic: no `Math.random`, `Date.now`, `performance.now`, `Date(`, `crypto`;
  no DOM, storage or network (also through `globalThis.`, `self.` or `window.`). `engine/` uses no DOM or storage.
  Take time and randomness from the host (`options.clock`) or the input.
- The ratchet: `engine/**` and `render/**` (not `render/art-classic`, `render/assets`) may not gain world words
  (`dock|harbour|ship|island|...`). Pins only go down: `UPDATE_RATCHET=1 node --test tools/test/mod-ready-ratchet.test.mjs`.

## Commands

```sh
npm ci                                   # dev deps: playwright-core, pngjs, pixelmatch (tools only)
npm test                                 # all unit tests, no browser
npm test -- adapters/switchboard         # one area (any folders or files)
npm run check                            # plugin indexes fresh, syntax, boundary lint, entry exports, tests
npm run plugins                          # rewrite the committed plugin indexes after adding or removing a plugin
npm run test:compat                      # Agentville compatibility
npm run test:visual                      # renders vs tools/visual/goldens/<platform>/
npm run goldens:update [-- <scene>]      # only when a picture change is intended
npm run render -- <snapshot.json> <out.png> [--world id --zoom z --t s --size WxH]
npm run new -- <world|adapter|overlay> <id> [--extends id] [--skin-only]
npm run plugin -- check <kind> <id|all>  # validate + lint + that plugin's tests
npm run preview -- <kind> <id>           # fixtures with the plugin beside its base, diff, out/preview/
npm run gallery                          # every world and overlay x every fixture
npm run demo                             # demo page with a fixture picker
```

Browser runs (render, visual, preview, gallery, demo) use headless Chromium through playwright-core. They never open a
window.

## How to

**Add an adapter** (a new snapshot source):
1. `npm run new -- adapter <id>`.
2. Write `toSnapshot(input, opts)` in `adapters/<id>/index.js`: build a SnapshotSource, return
   `toSnapshotView(source, { now: opts.now })`. Pure; take the clock as `opts.now`.
3. Put a real-shape sample input (fake data only) in `adapters/<id>/fixtures/` and tests in `adapters/<id>/test/`.
4. `npm run plugin -- check adapter <id>`, then `npm run preview -- adapter <id>`.
5. Write `adapters/<id>/README.md` (input shape, mapping table). Add your CODEOWNERS line.

**Add a world or a skin:** [docs/skins.md](docs/skins.md) ("Make a new skin") and [docs/plugins.md](docs/plugins.md).
In short:
1. `npm run new -- world <id> --skin-only --extends agentville.fantasy` (a look only) or `--extends <id>` (a world).
2. Edit `worlds/<id>/skin.js` (a skin) or the hooks in `index.js` (a world).
3. `npm run preview -- world <id>` and open `out/preview/world/<id>/index.html`.
4. `npm run plugin -- check world <id>`; `npm test -- worlds/<id>`.

**Add an overlay:**
1. `npm run new -- overlay <id>`.
2. Write `draw(frame)` (see `OverlayFrame` in `host/village.js`): draw from `frame.t`, never a wall clock.
3. Put the options a host passes in `overlays/<id>/fixtures/preview.json`; `npm run preview -- overlay <id>`.
4. `npm run plugin -- check overlay <id>`.

**Add a new plugin kind:** [docs/plugins.md](docs/plugins.md), "Add a new kind" (one entry in `tools/kinds.mjs`).

**Change the snapshot contract:** add an optional field only. Update `contract/types.js` and the validator, bump
`SNAPSHOT_MINOR` in `contract/version.js`, add a `compat/` test that an older snapshot still renders the same, and a
CHANGELOG entry. A rename or removal bumps `SNAPSHOT_VERSION` and adds an upgrade step in `contract/upgrade.js`.

## The macOS app (`apps/macos/`)

Swift + AppKit with one WKWebView that loads this package from the app bundle. Build: `apps/macos/build.sh --arm64`
(universal without the flag); release: `apps/macos/release.sh [--publish]`. Details, install and Gatekeeper steps:
[apps/macos/README.md](apps/macos/README.md).

- **Verify the app with `scity`, not screenshots of the screen.** `SwitchboardCity.app/Contents/MacOS/scity` talks to
  the running app over an owner-only socket: `scity state [--sample S]` (data source, poll timing, render loop state
  and why, footprint and CPU), `scity scene` (islands, villagers, labels, badges, ships, camera, warnings),
  `scity png <out.png>` (pixels from the web view; no Screen Recording permission), `scity do select|zoom|camera|reload|show|hide`,
  `scity fixture <file.json>` / `--live`. The scene comes from `village.describe()`.
- The app is read only towards Switchboard (GET on the daemon's `agent.sock`), keeps summaries and PR titles in memory
  only, and must not open a path a caller names (a path under `~/Documents` blocks the app on a privacy prompt).
- Cost rules: nothing draws or polls faster than 60 s while the window is off screen; measure with
  `scity state --sample 30` before and after a change that could cost RAM or CPU.

## Do not

- Do not edit generated files: `worlds/index.js`, `adapters/index.js`, `overlays/index.js` (`npm run plugins`).
- Do not update goldens to make a test pass. Update them only for an intended picture change, and say so in the PR.
- Do not raise a ratchet pin, or add an exception to the boundary lint, to make your change pass.
- Do not change `render/art-classic/**`: it is a copy of Agentville's classic art, kept pixel-identical.
- Do not change persisted keys (`va.engine2.*`, `va.cam.e2*`, `va.cityCap`): Agentville users have saved towns.
- Do not change what `#agentville/mod` exports, or `API_VERSION`, without the mod API versioning steps in
  `engine/mod/api.js`.
- Do not commit personal data: real names, emails, home paths, real agent or project names. Fixtures use fake data.

## Known ambient reads

The host layer takes its document, clock, store and dev search from `createVillage` options. A few renderer files
still read browser globals: `document.createElement('canvas')` for offscreen canvases, `performance.now()` for frame
budgets, and `render/actor-art.js` / `render/map-tile-store.js` read `localStorage` and `location.search` for two dev
flags (`?folk=ninja`, map-tile options). None of them change the layout.
