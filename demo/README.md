# Village demo

`npm run demo` serves the package on `http://127.0.0.1:5280/demo/` (a free port: `npm run demo -- 5300`). It runs `tools/plugins-index.mjs` first and writes `demo/fixtures.json`, the list the picker reads (gitignored).

The page lists every snapshot in `fixtures/engine/` and "Switchboard: fake roster", which goes through `adapters/switchboard`. The clock is pinned to the fixture's `now`, so a picture is the same on each load. The message-traffic checkbox adds `overlays/message-traffic`; it starts on for the roster, which has two pending messages.

Zoom buttons: `zoom-in`, `zoom-out`, `zoom-reset`. `?zooms=fine` uses the fine zoom ladder (smooth wheel and pinch; + - 0 keys); `globalThis.demoVillage` is the village, for browser checks. The page is ready when `#cv` has `data-engine="ready"`.

The page needs the import map `{"#agentville/mod": "/engine/mod/public.js"}` (it is in `index.html`), because the engine imports its world API by that name.
