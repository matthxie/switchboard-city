# Contributing

## One area per pull request

A pull request touches one area (see the layout table in [AGENTS.md](AGENTS.md)), plus its own CODEOWNERS line if it
adds a plugin. The exception is a reviewed core change across `contract/`, `engine/`, `render/` and `host/`: say why
in the PR description.

The boundary lint (`npm run lint:boundary`, part of `npm run check` and CI) enforces that areas import only each
other's public entry files, that layers depend one way, and that plugins never import each other.

## Plugins

Worlds, adapters and overlays are plugins: a folder under `worlds/`, `adapters/` or `overlays/`, owned by its author.
The plugin indexes (`worlds/index.js`, `adapters/index.js`, `overlays/index.js`) are generated and committed. Commit the index that `npm run new` rewrites with your plugin. If two plugin PRs conflict on an index, do not merge it by hand: run `npm run plugins` and commit the result. Start with
`npm run new -- <kind> <id>` and follow [docs/plugins.md](docs/plugins.md). A plugin PR touches only its folder and
adds one line to `.github/CODEOWNERS`:

```
/adapters/<your-id>/ @your-handle
```

## Before you open a PR

1. `npm run check` (syntax, boundary lint, entry exports, unit tests).
2. `npm run test:compat` when you touch `contract/`, `engine/mod/`, persisted keys or a first-party world.
3. `npm run test:visual` when you touch anything that draws. If a picture change is intended, run
   `npm run goldens:update -- <scene>` and say which goldens changed and why.
4. Fill in the PR template checklist.

## Contract changes

The snapshot contract is versioned (`contract/version.js`). Within a major version a change only adds optional
fields: bump `SNAPSHOT_MINOR`, add a compat test, add a CHANGELOG entry. A breaking change bumps `SNAPSHOT_VERSION`
and adds an upgrade step from the old shape in `contract/upgrade.js`, so hosts that send the old shape keep working.

## Releases

Semver tags (`vX.Y.Z`). Hosts pin a tag. Every release has a CHANGELOG entry. A contract change or a mod API change
names its version bump and its compat entry there.

## Style

Plain ES modules, no runtime dependencies, no build step. Pure functions where possible; the clock and random draws
are injected. Comments say why, not what. Error messages say what to fix.
