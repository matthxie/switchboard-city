# render

The Canvas2D renderer: sprites, ground, depth slicing, lighting, labels, badges, effects and the camera math.

- Public entry: `render/index.js`. Imports the engine only through `engine/index.js`.
- `art/` the engine's own art and the rasteriser; `art-classic/` a copy of Agentville's classic art (`iso.js`,
  `props-art.js`, harbour art), kept pixel-identical, outside the ratchet; `assets/ninja-adventure/` CC0 sprite sheets.
- `overlay/` labels and badges; `debug/` grid views and the debug facts.

Test only this area: `npm test -- render`. Pictures: `npm run test:visual`.
