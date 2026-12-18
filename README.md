# Switchboard City

The Agentville village engine as a standalone package: an isometric pixel-art village of agent sessions, drawn with
Canvas2D, with no runtime dependencies. It was extracted from [Agentville](https://github.com/qin2500/agentville),
created by Anthony Qin (MIT), so that Agentville and other hosts (first Switchboard, a team session roster) use one package.

- Plain ES modules. No build step. Node 22.13+ for the tools and tests.
- Deterministic: the layout is seeded by names, and worlds may not read a clock or `Math.random`.
- One public entry per area, one-way layers, plugins for worlds, adapters and overlays.

## Install

Pin a tag with an npm git dependency:

```json
"dependencies": { "@matthxie/switchboard-city": "github:matthxie/switchboard-city#v0.1.2" }
```

The generated plugin indexes (`worlds/index.js`, `adapters/index.js`, `overlays/index.js`) are committed, so the
package loads with no install scripts (`npm ci --ignore-scripts` works). After you add or remove a plugin, run
`npm run plugins`; `npm run check` fails while a committed index is out of date.

A bundling host (Vite, webpack) serves `render/assets/ninja-adventure/` itself and passes its URL as
`options.assetsBase`. Worlds import `#agentville/mod`; the package maps it in its own `package.json` `imports`.

## Quick start

```js
import { createVillage, webStore } from '@matthxie/switchboard-city';

const village = createVillage(
  { select: (id) => openAgent(id), activate: (id) => openTerminal(id) },
  { elements: { root, canvas }, store: webStore(localStorage) },
);
village.update({ agents: [{ id: 'a1', name: 'api-refactor', project: 'payments-service', bucket: 'building' }] });
```

`npm run demo` serves a page with a fixture picker (all frozen fixtures and a fake Switchboard roster).

## Host API

`createVillage(host, options) -> Village` (`host/village.js`, JSDoc types there).

| `host` | |
|---|---|
| `select(id, { fromVillage, pan })` | required. A click picked an agent (`null`: empty ground). |
| `activate(id, { x, y })` | required. A double-click on an agent. |
| `menu?(id, at)` | the agent's context menu. |
| `narrow?()` | the app's narrow layout. The engine does not read it; your own `select` can. |
| `visible?()` | live check that the village is on screen (default true). |
| `canPan?()` | `setSelected` may pan to the agent now (default true). |
| `showQuiet?()` | the "N quiet projects hidden" note's Show button. |
| `openPanel?(href)` | optional PR panel. Without it, dock and ship hits do nothing. |
| `render?(frame)` | render hook after each frame, above the world, below the labels. |

| `options` | |
|---|---|
| `elements` | `{ root, canvas, labels?, quietNote?, doc? }`. Default: `#village`, `#cv`, `#labels`, `#quiet-note`. |
| `store` | `{ get(key, fallback), set(key, value) }`. Default: in memory, with a fixed seed, so each load of a snapshot draws the same town. `webStore(localStorage)` persists; the town's seed is then made once per install. |
| `world` | world id (default `agentville.fantasy`). Unknown ids fall back to the default. |
| `clock` | `{ now(), perf() }` in ms. Default `Date.now` and `performance.now`. |
| `dev` | `{ search, fixtureUrl }`: dev query params (`?fixture=`, `?t=`, `?seed=`, `?debug`, ...). Default: none. |
| `overlays` | `Overlay[]` (`{ id, draw(frame) }`), see `overlays/`. |
| `traffic` | the message-traffic overlay (`overlays/message-traffic`). Default off. |
| `icon`, `assetsBase` | label icon markup; sprite-sheet URL. |
| `fps` | frame rate of the ambient animation, 0 to 60 (default 8). `0`: no ambient animation; the village draws only on a change (snapshot, camera, input, sprites loading). Camera tweens still run at the display rate. |
| `memory` | render cache budgets (`render/memory.js`). Default: full budgets. `'low'`: sprite cache 16 MB, ground bakes 8 MB, Map tile pages 8 MB, 2 actor-atlas pages, no idle prefetch, no Map tiles stored in IndexedDB. Or `{ preset?: 'low', spriteMB?, groundMB?, tileMB?, atlasPages?, prefetch?, tileStore? }`. With `village.release()` a host drops the caches while the village is hidden. |

`Village`: `update(snapshot)`, `setSelected(id, { pan })`, `setActive(on)`, `setFps(n)`, `release()`, `refit()`, `key(k)`, `showAllTags(on)`,
`setBubbles(on)`, `camera()`, `setCamera(c)`, `saveLayout()`, `setGridMode(m)`, `addOverlay(o) -> remove`,
`destroy()`, `debug()`, `describe()` (the drawn scene as JSON: projects, agents with screen rects, labels, badges,
camera, loop state; computed only when called), and `dev.{perf, step}` under `?debug`.

Other hosts' worlds: `registerWorlds([mod, ...])` before `createVillage`, same mod API as Agentville's `mods/<id>/`.

## Snapshot contract

`update()` takes a **SnapshotSource** (plain JSON) or a built **SnapshotView**. Types: `contract/types.js`.

```js
{
  v: 1,                    // optional; the contract major
  now: 1794484800000,      // optional; ms. The host clock when missing
  agents: [{ id, name, project, bucket, severity, prompt, needsYou, role, parentId, prs, live, hidden, important,
             since, lastActivityAt, ... }],
  everyone: [...],         // optional; every agent, for parent lookups
  projects: [{ name, prs: [{ id, live }], transcriptBytes, agentsEver, world? }],
  dock: { loading, sailed, total, level } | null,
  hideQuiet, reduceMotion, counts,
  layout,                  // optional (contract 1.3): 'apart' | 'shared' (default)
}
```

- `bucket`: `building` (working), `waiting` (needs a person), `stalled` (an error or a prompt), `resting` (idle).
- `project.world` (contract 1.1): the world whose skin draws that project's island. The layout stays the page world's.
- `project.label` (contract 1.3): optional; the text of the project's sign in place of its name (display only: `name`
  stays the key). The Switchboard adapter sets it from an engineer's island file (`islands/`).
- `layout` (contract 1.3): optional. `'apart'` gives every project an area of its own, apart from the others (the
  fantasy world draws each as an island with sea between: an archipelago). Absent or `'shared'`: every project round
  one square, as before. Placement is seeded by the project name, and a project never moves when another one comes or
  goes. The Switchboard adapter sets it with `toSnapshot(input, { islands: true })`.
- `agent.needsYou` (contract 1.2): optional boolean; `true` means the agent waits on the person looking at the village.
  It wears a "needs you" badge instead of its status badge (an error or a notice still comes first).
- An Agentville `/api/agents` payload passes the validator, but as it is it shows hidden agents and does not hide quiet
  projects (the payload has no `hideQuiet`). Pass it through `adapters/agentville`
  (`toSnapshot(payload, { showHidden, hideQuiet, reduceMotion, selected })`), which filters it as Agentville's list does.
- `reduceMotion`: the host's setting. The viewer's OS setting (`prefers-reduced-motion`) also applies, read on each
  frame, so a change to it needs no `update()`.
- `validateSnapshot(src) -> { ok, errors }` and `assertSnapshot(src)` check a source at the boundary. Each error
  names the path and the fix. `update()` throws a `SnapshotError` for an invalid source.

**Versioning.** `SNAPSHOT_VERSION` (major, now 1), `SNAPSHOT_MINOR` (now 4), `CONTRACT_VERSION` (`'1.4.0'`). Within
a major, fields are only added and are optional. A renamed or removed field bumps the major and adds an upgrade step
to `contract/upgrade.js`, so old inputs keep working. Every contract change gets a CHANGELOG and a `compat/` test.

## Layout

| Area | Entry | What |
|---|---|---|
| `contract/` | `contract/index.js` | snapshot types, version, validator, compat shim. Imports nothing else. |
| `engine/` | `engine/index.js` | layout, nav, sim, mod API (`engine/mod/public.js` = `#agentville/mod`). Pure, no DOM. |
| `render/` | `render/index.js` | Canvas2D renderer, sprites, labels, effects, camera math. |
| `host/` | `host/index.js` | `createVillage`, input, camera control, stores. |
| `worlds/<id>/` | `index.js` | worlds (mods): `agentville.base`, `agentville.fantasy`, `agentville.dusk` and `agentville.frost` (skins). |
| `adapters/<id>/` | `index.js` | `toSnapshot(input, opts) -> SnapshotView`: `agentville`, `switchboard`. |
| `overlays/<id>/` | `index.js` | drawing hooks: `message-traffic`. |
| `fixtures/engine/` | | frozen snapshots; the tests' and goldens' inputs. |
| `islands/` | `schema.js` | one file per engineer (`<handle>.json`: island name, world); `islands/README.md`. |
| `tools/`, `compat/`, `demo/`, `docs/` | | tooling, compatibility tests, demo page, guides. |

Layers are one-way: `contract <- engine <- render <- host`. Plugins import only `contract/index.js` (adapters,
overlays) or `#agentville/mod` (worlds). `npm run lint:boundary` enforces it.

## Commands

| | |
|---|---|
| `npm test [-- <folder or file>]` | unit tests (no browser); one area with `npm test -- adapters/switchboard` |
| `npm run check` | syntax, boundary lint, entry-export check, tests |
| `npm run test:compat` | backward compatibility with Agentville |
| `npm run test:visual` / `npm run goldens:update` | headless renders against goldens |
| `npm run render -- <snapshot.json> <out.png>` | render any snapshot to a PNG |
| `npm run new -- <kind> <id>` | scaffold a world, adapter or overlay |
| `npm run new -- island <handle> [--github <login>]` | add your island file and its CODEOWNERS line |
| `npm run plugin -- check <kind> <id\|all>` | validate, lint and test one plugin |
| `npm run preview -- <kind> <id>` | render fixtures with a plugin beside its base, with a diff |
| `npm run gallery` | every world and overlay times every fixture (`out/`, gitignored) |
| `npm run demo` | the demo page |

Guides: [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md), [docs/plugins.md](docs/plugins.md),
[docs/skins.md](docs/skins.md), [tools/README.md](tools/README.md).

## License and credit

MIT. The engine, the first-party worlds, the classic art and the fixtures come from Agentville by Anthony Qin and the
Agentville contributors (see [NOTICE](NOTICE)). The sprite sheets in `render/assets/ninja-adventure/` are CC0.
