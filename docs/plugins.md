# Plugins

A plugin extends the village without a change to `contract/`, `engine/`, `render/` or `host/`. There are three kinds:

| Kind | Folder | What it is |
|---|---|---|
| world | `worlds/<id>/` | A mod: the rules, the layout hooks and the look of a town. Its skin (`skin.js`) is part of the world. |
| adapter | `adapters/<id>/` | Turns the data of one product into a snapshot: default export `{ id, version, toSnapshot(input, opts) }`. |
| overlay | `overlays/<id>/` | Draws above the village: default export `createOverlay(opts) -> { id, draw(frame) }`. |

Every kind works the same way: a folder per plugin, a template to copy, a validator, boundary rules, its own tests, and
one set of commands. The kinds are declared in one place: `tools/kinds.mjs`.

## Commands

| Command | What it does |
|---|---|
| `npm run new -- <kind> <id>` | Copies the kind's template to `<folder>/<id>`, writes the id, and regenerates the plugin indexes. A world also takes `--extends <world id>` and `--skin-only`. A bad id or an existing folder stops it with a message that says what to do. |
| `npm run plugin -- check <kind> <id\|all>` | The kind's validator, the boundary lint of the folder, and the plugin's own tests (`<folder>/<id>/test/`). `all` checks the template and every plugin of the kind. `--no-tests` skips the tests. |
| `npm run plugin -- list [kind]` | The registered plugins. |
| `npm run preview -- <kind> <id> [--fixtures a,b] [--zoom 0.25\|0.5\|1\|2] [--base <world id>]` | Renders the plugin on the fixtures beside its base, with a pixel diff and a side-by-side image, into `out/preview/<kind>/<id>/` and its `index.html`. |
| `npm run preview -- gallery [--zoom z]` | Every world and overlay on every fixture, into `out/preview/gallery/index.html`. Default zoom 0.5. |

What `preview` compares:

- world: the world vs its base (`--base`, else its `extends` parent, else `agentville.fantasy`; `agentville.fantasy` is
  compared with `agentville.base`). Default fixtures: all of `fixtures/engine/*.json` and the Switchboard roster.
- overlay: the render with the overlay vs the same render without it. The overlay's
  `fixtures/preview.json` (`{ "fixtures": [...], "options": { ... } }`) names its default fixtures and the options a host
  passes; each option value reaches the overlay as a getter (`edges: () => value`).
- adapter: no base. It runs the adapter over each sample input in `adapters/<id>/fixtures/*.json` and renders the result.

Presets and aliases (they call the commands above; there is no second implementation):

| Preset | Same as |
|---|---|
| `npm run skin -- <id> [options]` | `npm run preview -- world <id> [options]` |
| `npm run gallery [-- --zoom z]` | `npm run preview -- gallery [--zoom z]` |
| `npm run new-adapter -- <id>` | `npm run new -- adapter <id>` |
| `npm run mod -- new <id> [--extends <id>] [--skin-only]` | `npm run new -- world <id> ...` (kept for Agentville) |
| `npm run mod -- check <id\|all\|_template>` | `npm run plugin -- check world <id\|all>` |
| `npm run mod -- shots <id>` | World screenshots (overview and one zoom) into `out/mod-shots/<id>/`. |

Without `--`, npm keeps the options for itself (`npm run new world a.b --extends x.y --skin-only`); the tools read them
back from npm, so both forms work.

## The kind table

`tools/kinds.mjs` exports `KINDS`, one entry per kind. Every plugin tool reads it: the indexes
(`tools/plugins-index.mjs`), the boundary lint (`tools/mod-lint.mjs`), `new`, `check`, `list` and `preview`
(`tools/plugin.mjs`, `tools/plugins/core.mjs`, `tools/preview/lib.mjs`).

| Field | Meaning | world | adapter | overlay |
|---|---|---|---|---|
| `kind` | The name on the command line. | `world` | `adapter` | `overlay` |
| `folder` | Plugins live in `<folder>/<id>/`. Folders starting with `_` or `.` are not plugins. | `worlds` | `adapters` | `overlays` |
| `entry` | The file the index imports. | `index.js` | `index.js` | `index.js` |
| `index` | `<folder>/index.js` exports the default exports as an `array`, or keyed by id (`byId`). | `array` | `byId` | `byId` |
| `template`, `templateId` | The folder `new` copies, and the id written in it. | `_template`, `example.template` | `_template`, `__ID__` | `_template`, `__ID__` |
| `id` | The id rule `new` applies (`{ re, help }`); `null` when the kind's scaffold checks it. | `null` (reverse-DNS, never `agentville.*`) | lower-case, digits, `-` | lower-case, digits, `-` |
| `lint` | Boundary rules besides L4 and L5. `mod`: M1-M7. `contractOnly`: L3. `pure`: M5 and M7 (no clock, random, DOM, storage or network). `engineImport`: the one engine file that may import `<folder>/index.js` (E1). | `mod`, `engineImport: engine/mod/registry.js` | `contractOnly`, `pure` | `contractOnly`, `pure` |
| `picture` | How it changes a render. `world`: render option `world: id`. `overlay`: render option `overlays: [{ id, options }]`. `source`: it makes the snapshot that is rendered. | `world` | `source` | `overlay` |
| `gallery` | A row per plugin in the gallery. | yes | no | yes |
| `tests` | The folder of a plugin's own tests. | `test` | `test` | `test` |
| `fixtures` | The folder of a plugin's own sample data. | none | `fixtures` | `fixtures` |
| `newOptions` | Options `new` takes. | `extends`, `skin-only` | none | none |
| `scaffold` | A kind-specific `new`; `null` copies the template and replaces `templateId`. | `tools/plugins/world.mjs` | `null` | `null` |
| `validate` | `(id, { root, expectedId }) -> { ok, problems, lines }`. | registry lint, determinism on every fixture | interface, each sample passes the contract and is deterministic | factory makes `{ id, draw }`; draw does not throw, pairs `save`/`restore`, is deterministic |
| `previewPlan` | `(id, { base }) -> { variant, base, fixtures?, scenes? }`: render options with the plugin and without it (`base: null` = no comparison), on the engine fixtures or the plugin's own scenes. | world vs base | own samples, no base | with vs without |

## Test harness

`tools/test-support/plugin-harness.mjs` is shared by the plugin tests, the validators and the preview:

- `loadFixture(name)`, `fixtureNames()`: the frozen snapshots in `fixtures/engine/`.
- `snapshot`, `agent`, `crew`, `project`, `NOW`: the builders of `fixtures/factories.js`.
- `buildWorldFor(name, worldIdOrMod)`: the world a world plugin builds on a fixture.
- `pluginFixtures(folder, id)`, `fixturesIn(new URL('../fixtures', import.meta.url))`: a plugin's sample inputs.
- `runAdapter(adapter, input)`: `{ view, source, problems }`, with the contract check and a determinism check.
- `recordingCtx()`, `overlayFrame(opts)`, `drawOverlay(overlay, opts)`: an overlay draw against a fake context that
  records its calls.

The templates' tests use it, so a new plugin starts with a test that passes.

## Add a plugin of an existing kind

1. `npm run new -- <kind> <id>` (a world: add `--extends <id>`, or `--skin-only --extends <id>` for a new look only).
2. Edit `<folder>/<id>/index.js` (a skin-only world: `skin.js`). An adapter: put a real sample input in
   `fixtures/`. An overlay: put the options a host passes in `fixtures/preview.json`.
3. `npm run plugin -- check <kind> <id>` until it says `ok`.
4. `npm run preview -- <kind> <id>` and open `out/preview/<kind>/<id>/index.html`.
5. Write the README of the folder, then `npm run check`.

## Add a new kind

1. Make the folder and its template: `<folder>/_template/` with the entry file, a `README.md` and a `test/` that uses
   the harness. Write the template id (for example `__ID__`) where the plugin's id goes.
2. Write `tools/plugins/<kind>.mjs` with `validate(id, { root, expectedId })` and `previewPlan(id, opts)` (and
   `scaffold` only when copying the template is not enough). Import package code lazily inside the functions: the lint
   reads the kind table and must not load the engine.
3. Add one entry to `KINDS` in `tools/kinds.mjs` with the fields above.
4. Run `npm run plugins` and commit `<folder>/index.js` (generated, but committed so that an install without scripts
   has it). If hosts import the plugins one by one, add an `exports` entry in `package.json`.
5. If `picture` is new, teach `renderBatch` in `tools/preview/lib.mjs` and the render page what the render option means.
6. Run `npm run plugin -- check <kind> all` and `npm run check`.

No new script is needed: `new`, `check`, `list`, `preview`, the index and the lint pick the kind up from the table.

## The render contract

The preview renders with `openRenderer().render(snapshot, options)` from `tools/render/render.mjs`. `options.world`
selects a world. `options.overlays: [{ id, options }]` is the render option of the overlay kind: the render page must
import `/overlays/<id>/index.js`, call its factory with each option value as a getter, pass the overlays to
`createVillage`, and list their ids in its summary (`overlays: [...]`). A render that asked for overlays and does not
list them is reported as "tools/render does not apply overlays yet", and the gallery leaves those rows out with a note.
