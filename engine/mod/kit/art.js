// The art kit seam (additive to API v1; FEATURES 'art.kit', 'art.emissive', 'art.movers'): a world may bring its own
// pixel art in place of the default look. It is look only: nothing here reaches the layout, the nav grid or the sim, so a
// world that adds only a skin and an art kit still lays out tile for tile like its parent (registry LOOK_ONLY_KEYS).
// A world without `art` draws exactly as before: every seam is off by default. Pure: no DOM, no clock.
//
// ArtKitDecl (a world's `art`, all keys optional):
//   buildings: { [name]: ArtModule }   building art: pivot = the footprint's north corner; p = { w, h, v, tier, homes, site,
//                                     door, model, rank, core }: model the default model, rank the lot rank 'L'|'M'|'S'|null,
//                                     core 0 (the settlement's centre) .. 1 (its farthest building), in eighths
//   props:     { [name]: ArtModule }   prop art: pivot = the foot point; p = { kind, v, dir, len, w, h }
//   models:    { [model]: name | name[] }   which default models this kit draws, and with which of its own art: a building
//                                     model maps to a `buildings` name, any other model to a `props` name; a list picks
//                                     by a hash of the object id. '' draws nothing (a decal the kit drops). An entry may be a
//                                     function of { model, kind, rank, tier, homes, core, w, h, site, hash } that returns any
//                                     of these: the kit follows the world's own growth (tier, homes, lot rank, distance to the
//                                     centre) to draw a district, e.g. low art at the fringe and the tallest in the core.
//   site:      name                   the `buildings` art of a PR building site (data.owner 'pr' and data.building)
//   craft:     { token?: ArtModule, len?: number }   PR token art (a hull): pivot = the hull centre at the water; p = { head, accent,
//                                     flag, crates, hl }; len = keel length in tiles. berth?: ArtModule drawn under each hull at
//                                     its held berth (one per held berth, so it comes and goes with the hulls): a bay one keel
//                                     long (p.len = len, 1..3) along p.dir ('x' for facings 0/2, 'y' for 1/3), centred on the
//                                     hull; pivot = the bay's own north corner; p = { n, v: n, dir, len, face, row }, n = 1.. the
//                                     berth's number among the held berths of its venue (a berth names the north corner of 3 tiles
//                                     of water along its facing; the hull lies on their middle); face = the berth's facing 0..3
//                                     (seaward; with quay.along it runs along the edge and seaward is face + 1), row = its quay row (0 against the edge; 0 for a berth that is not a quay berth),
//                                     so a kit may draw what stands over a berth at the edge only while a hull holds it.
//                                     quay?: QuaySpec { kinds?, reach?, pitch?, rows?, along? } (FEATURES 'venues.quay',
//                                     engine/world/quay.js): this world's venues of those kinds moor their hulls in rows of bays
//                                     along the edge of the land (row 0 against the edge, facing out to sea, or alongside it
//                                     with along: true; more rows in straight lines past it) instead of at the berths their plan gives. It moves berths only:
//                                     no tile, no object, no random draw, so the world still lays out like its parent; it does
//                                     reach the sim (the hulls lie where the berths are). The world that draws a venue's owner
//                                     decides (its project's world, as the skin per project; else the page world).
//   decor(world, village, land) -> Array<{ model, tx, ty, w?, h?, v?, dir?, z?, floor?, clear? }>   extra look-only static objects
//                                     for one settlement (a `props` name each), e.g. a wall along its coast or a monorail track.
//                                     clear: the world's own low objects (trees, props, decals; never a building, a venue's object
//                                     or a PR's) that stand wholly on the tiles of such objects draw nothing, so a kit may pave
//                                     a yard over countryside. Look only: they stay in the layout, the nav grid and the sim.
//                                     land = { classAt(tx, ty), water(tx, ty), road(tx, ty), used(tx, ty) } (used: a static
//                                     object stands there). world.venues and village.prs let a kit dress a venue by its size.
//   movers(world, village, land) -> Array<{ id, model, path: [tx, ty][], speed, cars?, gap?, z?, phase? }>   objects that
//                                     move on a loop of tile centres (a `props` name, drawn per heading 'E'|'S'|'W'|'N' and car
//                                     index); the position is a pure function of the frame time (ctx.time), never a clock.
//                                     Or a continuous line: { id, model, line: [x, y][] (float tiles, a tile's centre is
//                                     (tx + .5, ty + .5)), closed? (default true: a loop), shuttle? (an open line run there and
//                                     back, eased, with dwell? seconds at each end), stops? (a closed line: indices into `line`
//                                     where the train's middle halts for dwell? seconds, braking into and pulling away from each
//                                     stop at an eased rate; between stops it runs at `speed`), heads? 4|8|16|32 (default 16),
//                                     bank? (default true), speed, cars?, gap? (arc length between cars), z?, phase? }: arc-length parameterised;
//                                     each car is drawn with p = { head, car, dir, heads, ang (radians, 0 = +x, pi/2 = +y), bank
//                                     -1|0|1 (leans into a curve) }, one cached frame per heading, bank, car role and lit state
// ArtModule = { name, frames?, emissive?, extent(p, style), draw(g, p, fx, fy, t, lit, style, eg), anchors?(p, style) }
//   eg: a second 2D context for the module's emissive pixels (only when `emissive`): they are drawn over the night veil.

import { cleanQuay } from '../../world/quay.js';

export const ART_FEATURES = Object.freeze(['art.kit', 'art.emissive', 'art.movers']);

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isModule = m => isObj(m) && typeof m.extent === 'function' && typeof m.draw === 'function';

/** Problems in a world's own `art` (plain { kind: 'art', mod, reason } records). A bad entry is skipped, never fatal. */
export function lintArt(art, modId) {
  const out = [], add = reason => out.push({ kind: 'art', mod: modId, reason });
  if (art == null) return out;
  if (!isObj(art)) { add('art must be an object (docs/plugins.md, the art kit); ignored'); return out; }
  for (const k of ['buildings', 'props']) {
    if (art[k] == null) continue;
    if (!isObj(art[k])) { add(`art.${k} must be an object of art modules`); continue; }
    for (const [n, m] of Object.entries(art[k])) if (!isModule(m)) add(`art.${k}.${n} needs extent(p, style) and draw(g, p, fx, fy, t, lit, style, eg)`);
  }
  if (art.models != null && !isObj(art.models)) add('art.models must be an object: { model: name | name[] }');
  for (const [model, v] of Object.entries(isObj(art.models) ? art.models : {})) {
    if (typeof v === 'function') continue;   // checked when drawn: a name it returns that the kit lacks draws the default art
    for (const n of Array.isArray(v) ? v : [v]) {
      if (n === '') continue;
      if (typeof n !== 'string' || !(art.buildings?.[n] || art.props?.[n])) add(`art.models.${model}: ${JSON.stringify(n)} is not one of art.buildings or art.props`);
    }
  }
  if (art.site != null && !art.buildings?.[art.site]) add(`art.site: ${JSON.stringify(art.site)} is not one of art.buildings`);
  if (art.craft != null && !(isObj(art.craft) && (art.craft.token == null || isModule(art.craft.token)))) add('art.craft.token must be an art module');
  if (isObj(art.craft) && art.craft.berth != null && !isModule(art.craft.berth)) add('art.craft.berth must be an art module');
  if (isObj(art.craft)) for (const reason of cleanQuay(art.craft.quay).problems) add(`art.craft.${reason}`);
  for (const k of ['decor', 'movers']) if (art[k] != null && typeof art[k] !== 'function') add(`art.${k} must be a function (world, village) -> list`);
  return out;
}

/** The art kit of a resolved chain (top first): the nearest world that declares one, frozen at the top level. */
export function artOf(mods) {
  const m = mods.find(x => x && x.art != null && isObj(x.art));
  return m ? Object.freeze({ ...m.art, owner: m.id }) : null;
}
