# Skins

A skin is the look of a world as plain data: colours and look choices. The layout (where towns, roads, lots, trees and
venues go) never reads it. So a new skin can change how a village looks, but it cannot move anything.

Each world keeps its look in one file, `worlds/<id>/skin.js`, and gives it to the engine as `skin` in `index.js`.
`agentville.fantasy` has the full skin; `agentville.dusk` and `agentville.frost` are small examples that change only the
palette.

## The skin shape

A skin is a frozen object of plain data: strings, numbers, arrays and objects. No functions. Colours are `'#rrggbb'`.
The full shape, with JSDoc types, is in `worlds/agentville.fantasy/skin.js`.

The engine reads four keys itself:

| Key | What it colours |
|---|---|
| `terrain` | Flat ground per terrain type name (`grass`, `street`, `lawn`, `yard`, ...) |
| `classes` | Terrain classes per name (`sea`, `shore`, `meadow`, `forest-floor`, ...) |
| `sea` | The open sea behind the map |
| `light` | `{ veil, glow }`: the night veil and the warm lamp glow |

Every other key belongs to the world. In `agentville.fantasy` its look code reads them:

| Key | What it is | Read by |
|---|---|---|
| `families` | 6 building families: roofs, walls, trims, windows, pavings, lamps, trees, folk outfits, hats, accents, and `streets` (which paving, pattern, lamp, tree, headwear and banner a family allows) | `style.js`, `classic/styles-pool.js` |
| `accentRoofs` | Storybook roofs some houses of every family wear | `style.js` |
| `tiers` | Street material and lamps by tier (hamlet, village) | `style.js` |
| `folk` | Skin tones, hair, the subs' garb, the boss's robe, fixed doll colours | `style.js`, `art/looks.js` |
| `ground` | Painted ground: water, quayside, countryside turf, flower drifts and beds | `ground.js` |
| `events` | Effect colours: dust, confetti, petals | `events.js` |

## What a skin may change, and what it may not

A skin may change every colour and every look choice above. It may not change the layout. That holds because:

- The layout hooks (`planSettlement`, `lots`, `layout`, `scatter`, `venues`, `freeLot`) never read the skin. Only the
  look code does: `hooks.style`, `actors.lookOf`, `ground.renderTile`, `events`. Look code gets the skin as
  `ctx.skin` or `nb.skin`, never by import of another world.
- The style code picks each look with a hash of the project name. The draws are the same for every skin. Keep each list
  as long as the parent's: then only colours change. A list of another length picks other entries (still only a look
  change), and the registry lint says so.
- A world that adds only a skin (and its parent's `features`) gets its parent's `layoutId`. The random draws of the
  layout (`ctx.rng`, scatter) are keyed on `layoutId`, so the world lays out tile for tile like its parent.

These values stay in the layout, although the look also uses them:

| Value | Where | Why it is layout |
|---|---|---|
| Village accent colours | `rules.js` `RULES.layout.accents` | The engine reads the count when it places blocks: neighbours get different accent numbers, and the number is saved (`blocks[name].acc`). |
| Tree and bush kinds in the countryside | `objects.js` scatter lists, `scatter.js` | The scatter hook picks the object model and its place in one draw. |
| Terrain codes, costs, tags | `terrain.js` | Walk costs and roads. Only the colours moved to the skin. |
| PR flag colours | `represent-pr.js` `FLAG` | They mean a status (failing, approved), like the engine's badge colours. |
| The style vocabulary and salts | `style-rules.js` | The names a look axis may take, and the hash salts. |

## Inheritance and tint

Along `extends`, skins merge: objects key by key, arrays and values replace (the child wins). A child skin may start
with a tint:

```js
export const SKIN = {
  tint: { toward: '#3a3466', amount: 0.4 },   // mix every inherited colour 40% toward this one
  sea: '#16305a',                              // then these values win, untinted
};
```

`sea` meets the island's own water at the edge of the map (`ground.water.deep` in `agentville.fantasy`), and only an equal
colour hides that edge. A tint gives both the same colour. A child that sets one of them sets the other too.

The registry lints a world's own skin: a key the parent's skin does not have (a typo), a colour that is not
`'#rrggbb'`, a list of another length, a function. Each message says what to fix. `npm run plugin -- check world <id>` prints them.

## A skin per project

A snapshot project may name a world: `projects[].world` (contract 1.1, optional). That project's island is drawn with
that world's skin: its houses, roofs, paving, folk and ground. The layout stays the page world's. The seam is the
style hook: `engine/world/rules-phase.js` gives `hooks.style` the project's skin as `ctx.skin`
(`engine/mod/registry.js` `skinFor`), and records `skinWorld` on the village. The renderer then paints that block's
ground from the same skin (`render/ground.js`), and, in the separate layout, every land tile of the project's area too
(beach, meadow, the ring road's edge), its shallows (water that is not the map's open water), and the islets and
shallows within 6 tiles of the area.

Art with colours of its own (trees, bushes, props, the jetty and its skiff, the ships, the fixed parts of a building
such as a windmill's stone and sails) has no skin key. A skin with a `tint` changes it too: the resolved world keeps its
tints (`skinTints`, root first), and the renderer rasters each sprite of that project (by its project, the owner of its
venue, or the area it stands in) from the style with the tints taken out, then mixes every pixel through the tints
(`render/skin-tint.js`). So the whole island takes the mix once, and a colour the skin sets itself keeps its value. This
runs once per sprite build; the tint joins the sprite key. A skin without a `tint` changes only what its keys colour.

The page world's skin is used instead when the named world is unknown, has no skin, or has a skin another world's
look code reads (another `skinRoot`; `agentville.base` is such a world). A 1.0 snapshot without `world` draws exactly as
before.

These stay the page world's, for every project: `sea` and the open water between islands (shared), `light` (the night
veil is one layer over the whole map), and the effect colours of `events` (the events hook gets the
page skin; a per-project skin there needs the host to pass one).

The Switchboard adapter sets it per engineer: `toSnapshot({ sessions, worlds: { ana: 'agentville.dusk' } })`, or
`session.world` (`adapters/switchboard/README.md`). `fixtures/engine/two-skins.json` shows two blocks in two skins;
`adapters/switchboard/fixtures/islands/islands-skins.json` (visual scene `switchboard-islands-skins`) three islands in
`agentville.fantasy`, `agentville.dusk` and `agentville.frost`.

## Make a new skin

1. Scaffold a skin-only world:
   `npm run new -- world <yourname.id> --skin-only --extends agentville.fantasy` (`npm run mod -- new` still works).
   It writes `worlds/<id>/index.js` (`extends`, the parent's `features`, `skin`), `worlds/<id>/skin.js` and
   `worlds/<id>/test/skin.test.mjs`.
2. Edit `skin.js`. Start with a `tint`, then set the keys you want exactly. Every key is described in
   `worlds/agentville.fantasy/skin.js`. Add nothing to `index.js`: a hook or a rule there makes it more than a skin.
3. See it beside the base world: `npm run skin -- <id>` (the same as `npm run preview -- world <id>`; the pictures are in `out/preview/world/<id>/`). Or render one picture:
   `npm run render -- fixtures/engine/busy.json out/<id>.png --world <id>`.
4. Check the boundary: `npm run lint:boundary`. A world imports only `#agentville/mod` and its own files; it never
   imports another world.
5. Run its test: `npm test -- worlds/<id>`. It checks that the skin has no lint and that the world lays out exactly
   like its parent.
