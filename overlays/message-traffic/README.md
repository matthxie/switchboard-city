# message-traffic overlay

A thin line between two agents with a pending message, and a small dot that moves along it. 2 px, one accent colour, no glow. It is off unless a host passes it.

```js
import createTrafficOverlay from '@matthxie/switchboard-city/overlays/message-traffic';
import { trafficEdges } from '@matthxie/switchboard-city/adapters/switchboard';

const traffic = createTrafficOverlay({ edges: () => trafficEdges(roster) });
createVillage(host, { traffic });       // or: village.addOverlay(traffic)
```

`edges()` returns `[{ from, to }]` agent ids and is read on every frame. An edge draws only when the village draws both agents (`frame.pointOf` is not null for both). The dot position is a function of `frame.t` (sim clock), so a pinned clock gives the same picture each time.

Test: `node --test overlays/message-traffic`
