# Changelog

Semver. Hosts pin a tag. Contract and mod API changes name their version bump and compat test.

## 0.1.1

Name and links only: the package is `@matthxie/switchboard-city` and lives at github.com/matthxie/switchboard-city. Hosts change the dependency and import names; no code or contract change.

## 0.1.0

First release: the Agentville village engine as a package, extracted from qin2500/agentville at 6e6919c.

- Host API: `createVillage(host, options)` replaces Agentville's `createEngine(app)`. The host gives callbacks,
  DOM elements, a store, a clock and snapshots; the package reads no app state.
- Snapshot contract 1.1.0 (`SNAPSHOT_VERSION` 1, `SNAPSHOT_MINOR` 1): Agentville's snapshot shape (1.0) plus the
  optional `project.world` (1.1, a per-island skin) and `counts`. `validateSnapshot`, `assertSnapshot`,
  `toSnapshotView`. Compat: `compat/contract.test.mjs`, `compat/agentville-payload.test.mjs`, the skin compat test.
- Mod API unchanged: `#agentville/mod`, `API_VERSION` 1, the same hooks and the same lint rules M1-M7. Third-party
  worlds register with `registerWorlds`.
- Worlds: `agentville.base`, `agentville.fantasy` (its look moved into `skin.js`, pixel-identical), `agentville.dusk`
  (a skin-only example).
- Adapters: `agentville` (the `/api/agents` payload), `switchboard` (roster sessions and pending exchanges).
- Overlays: `message-traffic` (off by default).
- Fixes: Map-zoom renders that never settled (prefetch-queued sprites now drain); sprite anchors kept after a cache
  eviction (sails and flags no longer drop at Map zoom).
- Tooling: one plugin model (`npm run new`, `plugin check`, `preview`, `gallery`), boundary lint with layer rules,
  headless render, visual goldens, compat suite, CI.
