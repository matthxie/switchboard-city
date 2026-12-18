# Compatibility with Agentville

`npm run test:compat` (`node tools/run-tests.mjs compat`) checks that this package stays backward compatible with Agentville
at commit `6e6919c`, the last commit before the engine was extracted. Agentville adopts the package, so a failure here is
a breaking change for its users: fix the package, or make the change on purpose with a migration and edit the test in the
same commit.

| File | What it guards |
|---|---|
| `mod-api.test.mjs` | `#agentville/mod` exports every name the original `public.js` exported (written out in the test), with the same `API_VERSION` (1), `MOD_CODE_MAX` (199) and `FEATURES` (same entries in the same order; new ones only at the end). Third-party worlds depend on this. |
| `persisted-keys.test.mjs` | The store keys: `va.engine2.world` (bare for the default world, `.<id>` for others, `.demo` for demo towns), the fantasy world's `PERSIST` declaration (`also`, `import` of `va.world9` and `va.world8`), `va.engine2.seed` and the way the first seed is derived, `va.engine2.salt`, `va.cityCap` and its default 40, and the camera keys `va.cam.e2` and `va.cam.e2.<id>` (`host/village.js` builds them, so that test reads the exact line). A saved layout, camera or setting survives an update. |
| `third-party-mod.test.mjs` | A copy of `worlds/_template` with an `acme.*` id loads through `registerWorlds`, resolves with its parent chain, builds a town from a fixture and passes the mod lint, as a world and as a host `mods/<id>/` folder. An `agentville.*` id is refused. A duplicate or invalid id is skipped with a lint record. |
| `contract.test.mjs` | Every frozen fixture passes `validateSnapshot`. `toSnapshotView(fixture)` equals the old `makeView` output for that fixture except the added `v` field (compared by a digest of the old output, written in the test). The old names still exist: `makeView`, `toView`, `viewFromFixture`, `copyAgentFields`, `AGENT_FIELDS`. Contract 1.2 `agents[].needsYou` is optional: no fixture or the recorded Agentville payload sets it, and their views have no `needsYou` key. |
| `skins.test.mjs` | Contract 1.1 is additive: `SNAPSHOT_VERSION` stays 1 (`CONTRACT_VERSION` now `1.2.0`). Every 1.0 fixture (no `project.world`) builds the same grid, objects, blocks, styles and sprite keys as before skins (digests from `bb58e9b`, the commit before skins). A `project.world` the village does not know builds exactly like no world. |
| `layout-apart.test.mjs` | Contract 1.3 `layout` is optional: no frozen fixture sets it, their views and WorldInputs have no `layout` key, and `layout: 'shared'` builds the same grid, objects, blocks and looks as no layout. |
| `places.test.mjs` | Contract 1.4 `places` is optional: a 1.3 snapshot has no `places` key in its view or WorldInput and builds the same islands as a 1.4 snapshot whose places are the projects on show; `places` without `layout: 'apart'` is dropped. |
| `project-label.test.mjs` | Contract 1.3 `projects[].label` is optional: no frozen fixture has one and their views have no `label` key; a label changes neither the WorldInput nor the built world (grid, objects, blocks, looks). |
| `packed-install.test.mjs` | The packed package (only the files git commits) installs with `--ignore-scripts` and its entries `/`, `/mod`, `/adapters/switchboard` and `/overlays/message-traffic` import. Hosts that block install scripts depend on this. |

`compat/agentville-*.test.mjs` hold the tests of the Agentville adapter and are written separately.

When a test needs a new reference value (a digest, a key), take it from the Agentville commit above, not from this package.
