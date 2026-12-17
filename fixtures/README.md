# Fixtures

`fixtures/engine/*.json` are frozen `SnapshotSource` files (contract version 1). Tests, the headless render and the
visual goldens read them. **They are frozen: do not edit or regenerate one to make a test pass.** A changed fixture changes
every golden and every layout that was built from it. If a fixture must change, change it in its own commit and say why.

Every fixture has a fixed `now` (2026-11-12 12:00 UTC, `1794484800000`) so a snapshot never depends on the clock.

| File | What it shows |
|---|---|
| `citydemo.json` | 48 agents in 4 projects: the demo town (one project per size). No dock. |
| `busy.json` | A busy day: 417 agents in 40 projects of mixed size (hamlet to city), 4 PRs loading at the harbour. |
| `stress.json` | The stress town: 1,113 agents in 100 projects, 12 PRs loading. For perf and large-layout tests. |
| `stress-nested.layout.json` | Not a snapshot. The recorded layout steps of `stress.json` as it grew (4 steps), for the nested-growth test. |
| `sequence-50.json` | Not one snapshot. 50 polls, 30 s apart (`frames[]`, each with `now`, `agents`, `projects`, `dock`): status changes, a PR that opens and closes, an agent that leaves and returns, a new project, one that grows. |
| `harbour.json` | The harbour with 16 PRs loading and 136 sailed (tier 4). 5 projects, 49 agents. |
| `harbour-3.json`, `harbour-6.json`, `harbour-10.json` | The same town with 3, 6 and 10 PRs loading. |
| `harbour-few.json` | 4 PRs loading, 3 sailed in all: the smallest harbour (tier 1). |
| `harbour-mix.json` | 36 PRs loading, 3 sailed: the harbour full, every ship class. |
| `six-styles.json` | 6 projects that draw six different building styles. 42 agents, no dock. |
| `two-skins.json` | 2 projects of the same building family; `birch` names `world: 'agentville.dusk'` (contract 1.1), so it draws with the dusk skin and `amber` with the village's. Made from `six-styles.json` by hand. 14 agents, no dock. |
| `city-cap.json` | 4 projects (abbey, citadel, harbour, mill) with 108 agents, mostly waiting or resting: large towns for city-cap work. No test reads it yet. |

`factories.js` builds small snapshots for tests (`agent`, `project`, `crew`, `snapshot`); use it for a new test, not a new fixture.

## Regenerate

`node tools/engine/make-fixtures.mjs` writes `citydemo`, `busy`, `stress`, `harbour`, `harbour-3`, `harbour-6`, `harbour-10`
and `sequence-50` into `fixtures/engine/`. It is deterministic (seeded generator, fixed `now`). Two things to know:

- Only those eight come from the script. `harbour-few`, `harbour-mix`, `six-styles`, `two-skins`, `city-cap` and
  `stress-nested.layout.json` were made by hand or by another tool and are not rewritten.
- `citydemo.json` no longer matches the script: `host/city-demo.js` now builds 49 agents, the frozen file has 48. Do not
  copy the new output over it. `node tools/engine/make-nested-history.mjs` rewrites `stress-nested.layout.json`.

After a regeneration, run `git diff --stat fixtures/` and expect no change. Then run `npm run test:visual`: a changed
fixture shows up as a golden diff.
