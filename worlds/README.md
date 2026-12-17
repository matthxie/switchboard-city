# worlds

Worlds (mods): the rules, layout hooks, objects, behaviour and look of a village. A world imports only
`#agentville/mod` and its own files, and inherits with `extends`. Its look lives in `skin.js` ([docs/skins.md](../docs/skins.md)).

- `agentville.base`: the minimal world. `agentville.fantasy`: the default world. `agentville.dusk`: a skin-only example.
- `_template/`: the scaffold (`npm run new -- world <id>`). `worlds/index.js` is generated and gitignored.

Test one world: `npm test -- worlds/<id>`, or `npm run plugin -- check world <id>`.
