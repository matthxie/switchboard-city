# Tools

Every tool is plain Node (22.13 or newer). The only dependencies are dev dependencies: `playwright-core` (headless
Chromium for the render), `pngjs` and `pixelmatch` (the visual goldens).

| Command | What it does |
|---|---|
| `npm test` | Runs every `*.test.mjs` under `contract engine render host worlds adapters overlays compat tools` with `node --test` (no browser). Prints the files it ran. It does not rewrite the plugin indexes; a test fails when a committed index is out of date. `npm test -- adapters/switchboard tools/test/mod-layers.test.mjs` runs only those folders and files. |
| `npm test -- tools` | Runs only the tests of these tools. |
| `npm run check` | The local gate, in order, stopping at the first failure: the committed plugin indexes are up to date (else: run `npm run plugins`), every island file (`islands/<handle>.json`) passes `islands/schema.js` and has its CODEOWNERS line (`tools/islands.mjs`), syntax (`node --check` on every `.js` and `.mjs`), the boundary lint, the types step, then `npm test`. |
| `npm run test:compat` | Runs `compat/`: the package stays backward compatible with Agentville at `6e6919c` (see `compat/README.md`). |
| `npm run lint:boundary` | The boundary lint on this package (below). |
| `node tools/mod-lint.mjs --host <dir>` | Lints a host app's own worlds in `<dir>/mods/<id>/` with the mod rules M1-M7. `#agentville/mod` is this package's public barrel; a relative import of the host's deprecated stub `<dir>/web/src/engine/mod/public.js` (exactly that file) counts as `#agentville/mod`. Agentville runs `node node_modules/@matthxie/switchboard-city/tools/mod-lint.mjs --host .`. |
| `npm run render -- <snapshot.json> <out.png> [options]` | Renders a snapshot to a PNG with headless Chromium (below). |
| `npm run new -- <world\|adapter\|overlay> <id> [--extends <id>] [--skin-only]` | Makes a plugin from its kind's template (`docs/plugins.md`). |
| `npm run new -- island <handle> [--github <login>]` | Writes `islands/<handle>.json` (`{ v, handle, github }`) and its line in `.github/CODEOWNERS` (`tools/islands.mjs`; see `islands/README.md`). An island is a file, not a plugin kind. |
| `npm run plugin -- check <kind> <id\|all>` | A plugin's validator, the boundary lint of its folder and its own tests. `npm run plugin -- list [kind]` lists the plugins. |
| `npm run preview -- <kind> <id> [--fixtures a,b] [--zoom 0.25\|0.5\|1\|2] [--base <world-id>]` | Renders a plugin on the fixtures beside its base (a world: its `extends` parent, else `agentville.fantasy`; an overlay: the render without it; an adapter: none, it renders its own samples). Writes `out/preview/<kind>/<id>/<fixture>-<zoom>.png`, `.base.png`, `.diff.png`, `.side.png` (base \| plugin \| diff) and `index.html` with the pixel counts. |
| `npm run preview -- gallery [--zoom 0.5]` | Every world and overlay on every fixture into `out/preview/gallery/index.html`. `out/` is gitignored. |
| `npm run skin -- <world-id> [options]`, `npm run gallery`, `npm run new-adapter -- <id>` | Presets: `preview world <id>`, `preview gallery`, `new adapter <id>`. |
| `npm run test:visual` | Renders a fixed set of scenes and compares them with the goldens (below). |
| `npm run goldens:update` | Renders the scenes again and rewrites the goldens of this platform. |
| `npm run plugins` | Regenerates `worlds/index.js`, `adapters/index.js` and `overlays/index.js` (`tools/plugins-index.mjs`). They are generated and committed, so a host that installs the package with scripts off still has them. `npm run new`, `npm run render` and `npm run preview` rewrite them; `npm run check` and `npm test` only check that the committed files are up to date. |
| `node tools/mod.mjs new <id>` | Alias of `npm run new -- world <id>`: copies `worlds/_template` to `worlds/<id>` (id like `acme.autumn`, never `agentville.*`). |
| `npm run mod new <id> --skin-only --extends <world>` | A skin-only world in `worlds/<id>`: `index.js` (`extends`, the parent's `features`, `skin`) and `skin.js`. The parent must have a skin. See `docs/skins.md`. |
| `node tools/mod.mjs check <id\|all\|_template>` | Alias of `npm run plugin -- check world`: boundary check, registry lint, a determinism run on every fixture, and the world's tests. |
| `node tools/mod.mjs shots <id> [--fixture busy] [--zoom 0.25\|0.5\|1\|2] [--night] [--dry-run]` | Headless screenshots of a world into `out/mod-shots/<id>/`. `--dry-run` prints the plan only. |
| `node tools/static-server.mjs [port]` | Serves the package root read-only on 127.0.0.1. |
| `node tools/engine/make-fixtures.mjs` | Regenerates the frozen fixtures it owns (see `fixtures/README.md`). |
| `node tools/engine/footprint.mjs`, `shift-rate.mjs`, `variety-metric.mjs` | Reports on a fixture's town: ground per city, layout shifts as it grows, building variety. `shift-rate.mjs --classic` needs Agentville's classic code and fails here. |
| `node tools/engine/make-nested-history.mjs` | Rewrites `fixtures/engine/stress-nested.layout.json`. |

## The boundary lint

`tools/mod-lint.mjs` reads source text (comments are ignored; a JSDoc `import('...')` type is not an import). Test files
(`test/` folders, `*.test.mjs`) are not linted by the layer rules.

Mod rules, the same as Agentville's. They judge `worlds/<id>/` and a host's `mods/<id>/`:

| Rule | Meaning |
|---|---|
| M1 | A mod imports only its own files and `#agentville/mod` (or the relative path to `engine/mod/public.js`). |
| M2 | No package, `node:` or URL specifier, and no `import()` with a non-literal argument. |
| M3 | No import from another mod's folder. |
| M4 | The folder name equals `mod.id`, the id is reverse-DNS, and the `agentville.` prefix is for first-party worlds. Folders starting with `_` are exempt. |
| M5 | No `Math.random`, `Date.now`, `performance.now`, `new Date(`, a bare `Date()` call or `crypto` (`randomUUID`, `getRandomValues`). |
| M6 | Only first-party worlds may declare `ambient`. |
| M7 | No `fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `sessionStorage`, `indexedDB`, `document`, `window` or `navigator`. |

M5 and M7 match a name used bare or as a property of `globalThis`, `self` or `window` (`globalThis.fetch`,
`self.crypto`), not a property of another object (`opts.fetch`) or an object key.

`GRANDFATHERED` (in `mod-lint.mjs`) is the list of named files a first-party world may still import from outside its
folder. It is empty: `city-plan.js` and `styles-pool.js` moved into `worlds/agentville.fantasy/classic/`. The mechanism stays.

Which plugin folder gets which rules comes from the kind table (`tools/kinds.mjs`, field `lint`): M1-M7 for worlds,
L3, M5 and M7 for adapters and overlays (`lint.pure`). `engine/**` gets M7: the engine is pure, with no DOM, storage or network (it
may read its own clock). `lintPlugin(folder, id)` lints one plugin folder (`npm run plugin -- check` uses it).

Package rules. The layers are `contract <- engine <- render <- host`, each one importing only the ones to its left.

| Rule | Meaning |
|---|---|
| E1 | `engine/**` never imports a plugin folder (`worlds/`, `adapters/`, `overlays/`), except `engine/mod/registry.js` importing `worlds/index.js`. |
| L1 | A layer never imports a layer to its right. |
| L2 | An import from one area into another goes to the entry file: `contract/index.js`, `engine/index.js`, `render/index.js`, `host/index.js`. This also holds for `demo/` and the root `index.js`. |
| L3 | `adapters/<id>/` and `overlays/<id>/` import only `contract/index.js` and their own files (no packages, no `node:`). |
| L4 | Plugins (worlds, adapters, overlays) never import each other. |
| L5 | The layers never import plugins, `demo/`, `fixtures/`, `tools/` or `compat/`. |
| L6 | Layer files import no package and no `node:` module. |

`LAYER_GRANDFATHERED` holds the one known debt: `host/compat/dock-debug.js` imports
`worlds/agentville.fantasy/venues.js` (`decodeLevel`).

Exports for other tools: `checkModImports(modDir, { root })`, `checkHostMods(dir)`, `checkEngineImports(root)`,
`checkLayerImports(root)`, `lintPlugin(folder, id, root)`, `lintAll(root)`, `countWorldWords(root)`.

## The ratchet (E2)

`tools/test/mod-ready-ratchet.test.mjs` counts world words (`dock|harbour|ship|...`, the list in
`tools/mod-ready-ratchet.json`) in each file of `engine/**` and `render/**` and compares with the pins in that file. A count
above its pin fails; a count below also fails until you write it down with
`UPDATE_RATCHET=1 node --test tools/test/mod-ready-ratchet.test.mjs`, which only lowers. Never raise a pin by hand.

Out of scope: tests, `render/art-classic/**` (Agentville's classic art, copied as it is: it is full of dock and ship
sprites by design) and `render/assets/**` (CC0 sprite sheets). `contract/` holds the dock data model and is not counted.

## The types step of `npm run check`

There is no TypeScript here and no new dependency, so the step checks the public edge only. For each of
`contract/index.js`, `engine/index.js`, `render/index.js`, `host/index.js` and `engine/mod/public.js` it checks that the file
loads (a re-export of a missing name is a link error), that every exported name is bound to a defined value, and that every
name written in its own export statements is in the module. It also checks that `createVillage` in `host/village.js` keeps
its JSDoc block with `@param` for `host` and `options`, and that every function `contract/index.js` exports has a JSDoc
block before its declaration (`UNDOCUMENTED` in `tools/check.mjs` lists `copyAgentFields`, which has none yet).

## Headless render

```
npm run render -- fixtures/engine/busy.json out/busy.png
npm run render -- adapters/switchboard/fixtures/fake-roster.json out/roster.png --zoom 1 --world agentville.base
```

Options: `--world <id>`, `--zoom 0.25|0.5|1|2` (default: the whole town fits), `--t <seconds>` (the sim clock, default 20),
`--size 1200x800`, `--seed <n>` (default 1), `--night 0|1` (default 0), `--frame <n>` (for a fixture with `frames`),
`--focus dock` (centre on the harbour).

The input is any `SnapshotSource`. `tools/render/page.html` mounts `createVillage` with an in-memory store, a fixed salt and
seed, the clock pinned to `snapshot.now` and no labels. It waits until the art is ready and no sprite is queued, then
`tools/render/render.mjs` screenshots the canvas. Every render gets a fresh page, so the output depends only on the input.
Use `openRenderer()` from `tools/render/render.mjs` to render many snapshots with one browser.

## Visual goldens

`npm run test:visual` renders `busy`, `citydemo`, `harbour-6` (camera on the harbour), `six-styles` and, when
`adapters/switchboard/fixtures/fake-roster.json` exists, the Switchboard roster (through its adapter in `adapters/index.js`
unless the file already is a snapshot), and the island scenes `switchboard-islands-1`, `-3`, `-8`, `-20`, `-join`, `-ships` (0, 2 and 5 ships at the jetties) and `-skins` (three islands in three skins) from
`adapters/switchboard/fixtures/islands/` (the adapter with `islands: true`). Each scene is rendered at 800x520, at a map zoom (0.25) and a town zoom (1), and compared
pixel by pixel (pixelmatch, threshold 0.1) with `tools/visual/goldens/<platform>/<scene>-<zoom>.png`. First it checks that a
render is deterministic here (two renders, same bytes), and that panning leaves no stale pixel and moves the picture with the
world (`tools/visual/pan.check.mjs`: a cyberpunk island at night and by day, 1/2 to 2x, sub-pixel and large pans with the
trains running; each pan is compared with a fresh draw, and the canvas before and after a pan with each other; and on the
harbour-6 town at dpr 1 and 2, every click area, badge, label, overlay point and bird pixel moves by exactly as many device px
as the picture, while a HUD square an overlay draws at a fixed CSS point stays). A mismatch fails with the image name and the pixel count, and writes
the render and a diff to `test-results/visual/{actual,diff}/`. `npm run test:visual -- busy` runs the scenes whose name
contains `busy`. After a wanted change, run `npm run goldens:update` and commit the PNGs.

The goldens and the package's own tests (`test/` folders, `compat/*.test.mjs`) are not in the npm tarball (`.npmignore`); the
plugin templates keep their test. `compat/packed-install.test.mjs` checks that every path Agentville uses stays in it.

**Goldens are per platform.** Chromium can draw a few pixels differently on macOS and on Linux, so the folders are
`goldens/darwin/` and `goldens/linux/`, and a run compares only with its own platform. The committed set is `darwin`.
CI runs on Linux and has no `linux` folder yet, so its first visual run fails with "no goldens for this platform" and uploads the
renders as the `visual` artifact: download it, copy `actual/*.png` to `tools/visual/goldens/linux/`, commit them. (Or run
`npm run goldens:update` in a Linux container with Chromium.) `VISUAL_MAX_PIXELS=<n>` lets a run differ by up to `n` pixels;
the default is 0.

`npm run test:visual` needs the Chromium that `playwright-core` finds. Install it once with
`npx playwright-core install chromium-headless-shell`.
