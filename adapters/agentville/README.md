# Agentville adapter

Turns Agentville's `GET /api/agents` payload into a village `SnapshotView`. Pure: same input, same output.

It does what Agentville's web app does with a payload: keep the agents the list shows (hidden agents only with
`showHidden`), keep every agent the server sent in `byId` for parent lookups, and build the view with the contract's
`toSnapshotView`. The result equals the contract's `toView(S)` for the same app state.

## Entry

```js
import agentville from '@matthxie/switchboard-city/adapters/agentville';

const view = agentville.toSnapshot(payload, { showHidden, hideQuiet, reduceMotion, selected, now });
village.update(view);
```

- `payload`: the `/api/agents` response as the server sends it (`agents`, `projects`, `dock`, `counts`; other fields
  are ignored), or `null` before the first poll.
- `showHidden`: show agents the server marks `hidden`.
- `hideQuiet`: leave out projects that are quiet for a day. The selected agent's project always stays.
- `reduceMotion`: no walking or animation.
- `selected`: the selected agent id. With `hideQuiet`, the selected agent's project is kept only in a view built with
  that id. The village cannot rebuild a `SnapshotView` itself, so when the selection changes to an agent the last view
  left out, build the view again with the new `selected` and call `village.update(view)` before
  `village.setSelected(id)`. Agentville's `web/src/village-engine.js` does this in its `setSelected`.
- `now`: the clock for the quiet check, in ms. Default: the host clock.

Agentville itself keeps its app state mapping (`S`, DOM ids, the `va:dock` event, Settings) in its own
`web/src/village-engine.js`. This adapter has no DOM and no app state.

## Test only this adapter

```sh
node --test adapters/agentville compat/agentville-payload.test.mjs
```

`fixtures/api-agents.json` is a payload recorded from Agentville's server on its e2e fixture home, with neutral names.
To record a new one, run the server on a fixture home, save `GET /api/agents`, and replace private paths and names.
