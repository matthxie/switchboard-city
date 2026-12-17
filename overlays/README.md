# Overlays

An overlay draws on top of the village after each frame (below the labels). It is off unless a host passes it: `createVillage(host, { overlays: [...] })` or `village.addOverlay(overlay)`.

## Interface

A default export that makes `{ id, draw(frame) }`. `frame` has `ctx` (CSS px), `w`, `h`, `dpr`, `zoom`, `t` (sim clock, seconds), `agents`, `pointOf(id)` (an agent's head point, or null when not drawn) and `selected`. The full type is `OverlayFrame` in `host/village.js`. `draw` must not throw.

## Rules

- Import only `../../contract/index.js` and your own files. Never `engine/`, `render/`, `host/` or other plugins.
- Draw from `frame`. No `Date.now`, no `Math.random`: use `frame.t`.
- Keep it quiet: one accent colour, thin lines, no glow.

## Add one

1. Copy `overlays/_template` to `overlays/<id>` and replace `__ID__` with the id (lower-case, digits, `-`).
2. Write `draw(frame)` in `index.js`.
3. Add `test/<id>.test.mjs` with a fake canvas context that records calls.
4. Write the README: what it draws, what the host passes, how to test.
5. Run `node tools/plugins-index.mjs` (the generated `overlays/index.js` picks the folder up), then `node --test overlays/<id>`.
