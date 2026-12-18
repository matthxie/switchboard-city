# Switchboard adapter

Turns roster data from Switchboard, a team session roster, into a village snapshot: one island per engineer, one villager per session.

Public entry: `adapters/switchboard/index.js`

```js
import switchboard, { trafficEdges } from '@matthxie/switchboard-city/adapters/switchboard';
const view = switchboard.toSnapshot({ sessions, exchanges }, { now });   // a SnapshotView
const edges = trafficEdges({ sessions, exchanges });                      // [{ from, to }] agent ids
```

Both functions are pure. Pass `now` (ms) in `opts`, or as `input.now`. With neither, the contract uses the host clock.

## Input

```
{ sessions: Session[], exchanges?: Exchange[], worlds?: { [engineerHandle]: worldId }, now?: number }
Session  = { engineerHandle, handle, repo, branch, status, summary, lastHeartbeat, runtime, model, world? }
           status: 'working' | 'idle' | 'needs_human' | 'sleeping'
           lastHeartbeat: ISO string or ms
Exchange = { id, from, to, kind? }   a pending message; from and to are session handles
```

`worlds` and `session.world` are optional: the id of the world whose skin draws that engineer's island (for example
`agentville.dusk`). Only the look changes; the layout stays the village's world. `worlds[engineer]` wins over
`session.world`; of an engineer's sessions, the first that names a world counts. An id the village does not know draws
with the village's own skin (contract 1.1 `project.world`, `docs/skins.md`).

If two engineers have a session with the same handle, write the end as `<engineerHandle>:<handle>`. A bare handle that matches two sessions is an error. An end that matches no session is dropped.

## Mapping

| Switchboard | Village |
| --- | --- |
| engineerHandle | project (island) |
| session | agent; `id = sb:<engineerHandle>:<handle>`, `name = handle` |
| working | bucket `building` |
| needs_human | bucket `waiting` plus the "needs you" marker |
| idle | bucket `resting` |
| sleeping | bucket `resting`, `live: false` (indoors, quiet look) |
| pending exchange to a session | the same "needs you" marker on that session |
| lastHeartbeat | `lastActivityAt` in ms |
| dock | `null` (empty) |
| projects | one per engineer, `prs: []` |
| `worlds[engineer]` or `session.world` | `project.world` (that island's skin) |

The "needs you" marker is `prompt: 'question'` with `severity: 'attention'`. The sprite's status badge comes from `bucket` (`render/overlay/badges.js:36`, `waiting` shows the wait badge). The `prompt` field is what the engine reads as "needs" for the villager (`engine/mod/input.js:163`; `render/overlay/badges.js:35` uses the same field for stalled agents). `severity: 'attention'` is the contract's value for it (`contract/types.js:20`).

## Privacy

`summary`, `repo`, `branch`, `runtime` and `model` are dropped. Summary text can hold conversation text, so no free text reaches the village. The only text shown is the session handle and the engineer handle.

## Test

`node --test adapters/switchboard`

The fake roster is `fixtures/fake-roster.json` (invented handles only).
