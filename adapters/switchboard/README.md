# Switchboard adapter

Turns roster data from Switchboard, a team session roster, into a village snapshot: one neighbourhood per engineer (or,
with `islands: true`, one island per engineer), one villager per session.

Public entry: `adapters/switchboard/index.js`

```js
import switchboard, { trafficEdges } from '@matthxie/switchboard-city/adapters/switchboard';
const view = switchboard.toSnapshot({ sessions, exchanges }, { now });   // a SnapshotView
const edges = trafficEdges({ sessions, exchanges });                      // [{ from, to }] agent ids
```

Both functions are pure. Pass `now` (ms) in `opts`, or as `input.now`. With neither, the contract uses the host clock.

One bad session does not stop the roster. A session with an unknown `status` draws as `idle` (bucket `resting`); a
session with a missing or invalid `lastHeartbeat` gets `lastActivityAt: 0`. Each fallback calls `opts.onWarning(message)`
when you pass it; the message names the path, for example `sessions[3].status: ... got "flying". Drawn as idle (resting).`

```js
const view = switchboard.toSnapshot(roster, { now, onWarning: msg => console.warn(msg) });
```

Each engineer is an island of their own, with sea between the islands, when you pass `islands: true`. The adapter then
sets the snapshot's `layout: 'apart'` (contract 1.3). Without it, the engineers are neighbourhoods on one shared
island, as before.

```js
const view = switchboard.toSnapshot(roster, { now, islands: true });
```

An island's place is seeded by the engineer handle: a newcomer takes free sea next to the others, at a spot and with a
gap drawn from the handle, so the islands form a loose cluster, not a grid. Nobody else moves. An engineer who leaves
keeps their place for 14 days (the world's `reserveMs`) and comes back to it. An island grows with the engineer's
sessions (5 to 8 tiles round the town, each side 26 to 60 tiles), with at least 3 tiles between two areas. Each island
has an uneven coast (headlands and bays from the handle), the engineer's name label, trees and a jetty; small sandbars
lie in the water between islands.

A shape the adapter cannot draw (no `sessions` array, a missing `engineerHandle` or `handle`, a bad `world` or exchange,
duplicate sessions) still throws an `Error`.

## Input

```
{ sessions: Session[], exchanges?: Exchange[], worlds?: { [engineerHandle]: worldId },
  islands?: { [engineerHandle]: { name?: string, world?: string } },
  prs?: { [engineerHandle]: Array<{ id: number|string, title?: string, state?: 'open'|'merged' }> }, now?: number }
Session  = { engineerHandle, handle, repo, branch, status, summary, lastHeartbeat, runtime, model, world? }
           status: 'working' | 'idle' | 'needs_human' | 'sleeping'   (another value draws as idle, with a warning)
           lastHeartbeat: ISO string or ms                         (missing or invalid: 0, with a warning)
Exchange = { id, from, to, kind? }   a pending message; from and to are session handles
```

`islands` comes from the island files (`islands/<handle>.json`, see `islands/README.md`; `islandsInput(files)` in
`islands/schema.js` builds it). `name` is the text of that engineer's sign in place of the handle (contract 1.3
`project.label`; the project name stays the handle, the stable key). `world` is the island's look, like `worlds`.

`prs` holds each engineer's open and recently merged pull requests. An open PR is a ship moored at that engineer's
jetty (with `islands: true`; on the shared island, at the shared harbour). The first 20 open PRs per engineer, in the
order given, are drawn (`MAX_SHIPS`: the jetty's pier berth and its anchorage, two rows south of the island; a world
with quay bays moors them along its quay); the others are not drawn, so show the full count from your own data. A merged PR is not drawn: a ship that was open when the last snapshot came sails away. `id` is the PR number
(a positive integer or a string of digits). `title` is accepted and never passed on: no free text reaches the village,
and the village shows only the PR number, on the hull, at zoom 3. A PR with a bad `id`, an unknown `state`, or an
engineer with no session is skipped with a warning (`opts.onWarning`).

`worlds`, `islands[engineer].world` and `session.world` are optional: the id of the world whose skin draws that
engineer's island (for example `agentville.dusk`). Only the look changes; the layout stays the village's world.
`worlds[engineer]` wins, then `islands[engineer].world`, then `session.world` (of an engineer's sessions, the first
that names a world counts). An id the village does not know draws
with the village's own skin (contract 1.1 `project.world`, `docs/skins.md`).

If two engineers have a session with the same handle, write the end as `<engineerHandle>:<handle>`. A bare handle that matches two sessions is an error. An end that matches no session is dropped.

## Mapping

| Switchboard | Village |
| --- | --- |
| engineerHandle | project (a neighbourhood; with `islands: true`, its own island) |
| session | agent; `id = sb:<engineerHandle>:<handle>`, `name = shortName = handle` (world hooks name agents from `shortName`) |
| working | bucket `building` |
| needs_human | bucket `waiting` plus the "needs you" marker (`needsYou: true`) |
| idle | bucket `resting` (indoors, no status badge) |
| sleeping | bucket `resting`, `live: false`. Draws the same as idle: `live: false` changes the look only of an agent marked important, and the adapter marks none |
| pending exchange to a session | the same "needs you" marker on that session |
| lastHeartbeat | `lastActivityAt` in ms |
| dock | `null` (empty) without `prs` |
| `prs[engineer]`, `state: 'open'` (or none) | `dock.loading` entry `{ id: <number>, agentId: <engineer's first session> }`: a ship at that engineer's jetty (the fantasy world: the jetty `takes` the PRs that name its harbour, and the jetty site's `owner` keeps them to their own island). At most 6 per engineer. A ship is a cutter (no size is sent) with a cream pennant |
| `prs[engineer]`, `state: 'merged'` | `dock.sailed` entry (at most 6): not drawn; a ship that was open sails away |
| `prs[...].title` | dropped |
| projects | one per engineer, `prs: []` (PRs are ships, never building sites in the town) |
| `islands[engineer].name` | `project.label` (contract 1.3): the sign shows it in place of the handle |
| `worlds[engineer]`, else `islands[engineer].world`, else `session.world` | `project.world` (that island's skin) |
| `opts.islands: true` | snapshot `layout: 'apart'` (contract 1.3): an island per engineer, sea between, a jetty each |

The "needs you" marker is `needsYou: true` (contract 1.2) with `prompt: 'question'` and `severity: 'attention'`. `needsYou` gives the sprite its own badge, a question mark on magenta, unlike the blue wait badge of plain waiting (`render/overlay/badges.js`, `badgeKind`). The `prompt` field is what the engine reads as "needs" for the villager (`engine/mod/input.js:163`; `badgeKind` uses the same field for stalled agents). `severity: 'attention'` is the contract's value for it (`contract/types.js:20`).

## Privacy

`summary`, `repo`, `branch`, `runtime`, `model` and PR titles are dropped. Summary text can hold conversation text, so no free text reaches the village. The only text shown is the session handle, the engineer handle (or the island name from the engineer's own island file) and, at zoom 3, PR numbers.

## Test

`node --test adapters/switchboard`

The fake roster is `fixtures/fake-roster.json` (invented handles only). `fixtures/islands/islands-{1,3,8,20,join}.json`
are rosters of 1, 3, 8 and 20 engineers, and the 3 plus one more, for the island scenes of `npm run test:visual`.
`fixtures/islands/islands-skins.json` gives the 3 engineers three worlds (fantasy, dusk, frost) and two ships each.
`fixtures/islands/islands-ships.json` is the 3-engineer roster with island names and 0, 2 and 5 open PRs (and one merged),
for the scene `switchboard-islands-ships`. `test/islands-prs.test.mjs` tests islands and prs.
