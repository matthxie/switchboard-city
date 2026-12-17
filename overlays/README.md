# Overlays

An overlay draws on top of the village after each frame (below the labels). It is off unless a host passes it: `createVillage(host, { overlays: [...] })` or `village.addOverlay(overlay)`.

## Interface

A default export that makes `{ id, draw(frame) }`. `frame` has `ctx` (CSS px), `w`, `h`, `dpr`, `zoom`, `t` (sim clock, seconds), `agents`, `pointOf(id)` (an agent's head point, or null when not drawn) and `selected`. The full type is `OverlayFrame` in `host/village.js`. `draw` must not throw.

## Rules

- Import only `../../contract/index.js` and your own files. Never `engine/`, `render/`, `host/` or other plugins.
- Draw from `frame`. No `Date.now`, no `Math.random`: use `frame.t`.
- Keep it quiet: one accent colour, thin lines, no glow.

## Add one

1. `npm run new -- overlay <id>` (lower-case, digits, `-`). It copies `overlays/_template` with a test and updates the generated `overlays/index.js`.
2. Write `draw(frame)` in `index.js`. Test it with `drawOverlay` and `recordingCtx` from `tools/test-support/plugin-harness.mjs`.
3. Put the options a host passes, and the fixtures to show it on, in `fixtures/preview.json`: `{ "fixtures": ["busy"], "options": { "edges": [...] } }`. Each option value reaches the factory as a getter.
4. Write the README: what it draws, what the host passes, how to test.
5. `npm run plugin -- check overlay <id>`, then `npm run preview -- overlay <id>` (with the render beside the one without it). See `docs/plugins.md`.
