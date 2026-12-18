# contract

The snapshot contract: what a host or an adapter gives the village. Bottom layer: imports nothing outside `contract/`.

- Public entry: `contract/index.js`. Types: `types.js`. Version: `version.js` (`SNAPSHOT_VERSION`, `SNAPSHOT_MINOR`,
  `CONTRACT_VERSION`).
- `validateSnapshot` / `assertSnapshot` (`validate.js`): the boundary check, with errors that name the path and the fix.
- `toSnapshotView` (`upgrade.js`): any accepted input to a SnapshotView of the current version (the compat shim).
- `makeView` (`snapshot.js`): SnapshotSource to SnapshotView (quiet projects, the selected agent's project kept).
  `toView(S)` stays for Agentville.
- `rules.js` (pinned, folds, stoppedNote), `quiet.js` (which projects show), `dock.js` / `venue.js` (the PR venue part).

Test only this area: `npm test -- contract`. Changing it: see "Contract changes" in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Fields added in 1.x

| Field | Since | Meaning |
|---|---|---|
| `projects[].world` | 1.1 | The world whose skin draws that project's island. The layout stays the page world's. |
| `agents[].needsYou` | 1.2 | Optional boolean. `true`: the agent waits on the person looking at the village. It wears the "needs you" badge (a question mark on magenta, `render/overlay/badges.js`) instead of its status badge; only an error (`bucket: 'stalled'`, `severity: 'error'`) or a pushed `notice` comes first. Leave it out otherwise. It changes no bucket, no layout and no world hook input. |
| `projects[].label` | 1.3 | Optional string: the text of the project's sign in place of its `name` (for example an island's own name). Display only: `name` stays the key, and world hooks never see the label. The view keeps its first line, whitespace collapsed, cut to 40 characters; an empty label is dropped. |
| `layout` (top level) | 1.3 | Optional, `'apart'` or `'shared'` (the default). `'apart'`: every project gets its own area, apart from the others; the fantasy world draws each as an island with sea between, laid out as an archipelago. The view carries `layout: 'apart'` only when it is set. A source without it builds the same world as before. |

`prompt` and `severity: 'attention'` stay as they were: they still say what kind of input an agent waits for. Set
`needsYou` as well when the wait is for the viewer and should stand out from plain waiting.
