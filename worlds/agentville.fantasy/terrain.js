// agentville.fantasy terrain table: the city-plan GROUND codes with walk cost, tags and debug colour (village-mods.md §6.1.4).
// Pure data. Shape: TerrainTable (web/src/engine/mod/api.js).
// Tags: 'street' paved through-route, 'walk' actors may stand, 'water', 'over-water' stays walkable over sea terrain.
// `road` (optional, engine road class 1 PATH / 2 LANE / 3 STREET) is what plan-adapter writes to the road layer;
// a walkable type without it gets PATH.
import { GROUND } from './classic/city-plan.js';
import { SKIN } from './skin.js';

const G = GROUND;
// colours are look data: skin.js `terrain` (by type name) and `classes` (by class name); the codes, costs and tags are layout
const t = (code, name, cost, tags = [], road) => ({ code, name, cost, color: SKIN.terrain[name] ?? null, tags, ...(road ? { road } : {}) });

export const TERRAIN_TABLE = {
  types: [
    t(G.NONE, 'none', 255),
    t(G.GRASS, 'grass', 3),
    t(G.STREET, 'street', 1, ['street', 'walk'], 3),
    t(G.LANE, 'lane', 1, ['street', 'walk'], 2),
    t(G.PLAZA, 'plaza', 1, ['street', 'walk']),
    t(G.MARKET, 'market', 1, ['street', 'walk']),
    t(G.YARD, 'yard', 2, ['walk']),
    t(G.FIELD, 'field', 255),
    t(G.ORCHARD, 'orchard', 255),
    t(G.GARDEN, 'garden', 255),
    t(G.LAWN, 'lawn', 4),
    t(G.PASTURE, 'pasture', 255),
    t(G.WATER, 'water', 255, ['water']),
    t(G.BRIDGE, 'bridge', 1, ['walk', 'over-water']),
    t(G.WALL, 'wall', 255),
    t(G.FLOWERS, 'flowers', 255),
  ],
  byName: {},
  wildCost: 3,
  classes: undefined,   // set below, from CLASSES
  sea: { color: SKIN.sea },   // the open water behind the grid (renderer clear colour): the deep tone of ground.js, so the offing meets it
};
for (const ty of TERRAIN_TABLE.types) TERRAIN_TABLE.byName[ty.name] = ty.code;

/** Terrain classes (api.js TerrainClass): the terrain layer codes this mod's layout writes. Today's codes and debug
 *  colours, unchanged (core/grid.js TERRAIN). forest-floor is not wild: wild scatter grows on it but it costs 255, as today. */
export const CLASSES = [
  { code: 0, name: 'deep-sea', water: true, color: SKIN.classes['deep-sea'] },
  { code: 1, name: 'sea', water: true, color: SKIN.classes['sea'] },
  { code: 2, name: 'shore', wild: true, color: SKIN.classes['shore'] },
  { code: 3, name: 'grass', wild: true, grows: true, color: SKIN.classes['grass'] },
  { code: 4, name: 'forest-floor', grows: true, color: SKIN.classes['forest-floor'] },
  // M7 dress: the countryside round the towns (scatter.js decides where; ground.js paints them). All wild land, grown like grass.
  { code: 5, name: 'meadow', wild: true, grows: true, color: SKIN.classes['meadow'] },
  { code: 6, name: 'bloom-meadow', wild: true, grows: true, color: SKIN.classes['bloom-meadow'] },
  { code: 7, name: 'footpath', wild: true, grows: true, color: SKIN.classes['footpath'] },
  { code: 8, name: 'tall-grass', wild: true, grows: true, color: SKIN.classes['tall-grass'] },
  { code: 9, name: 'drift-gold', wild: true, grows: true, color: SKIN.classes['drift-gold'] },
  { code: 10, name: 'drift-rose', wild: true, grows: true, color: SKIN.classes['drift-rose'] },
  { code: 11, name: 'drift-violet', wild: true, grows: true, color: SKIN.classes['drift-violet'] },
  // The coast of the separate layout only (layout/islands.js; the shared layout never writes them): a beach of varying
  // width (land, like shore), the shallows and the sea round it in bands that follow the coast (water; the open water
  // past them stays deep-sea), and the harbour front by the jetty (land). ground.js paints them and their neighbours as
  // one smooth coast; see coastPixels there.
  { code: 12, name: 'beach', wild: true, color: SKIN.classes['beach'] },
  { code: 13, name: 'shallows', water: true, color: SKIN.classes['shallows'] },
  { code: 14, name: 'coastal-sea', water: true, color: SKIN.classes['coastal-sea'] },
  { code: 15, name: 'harbour-front', wild: true, color: SKIN.classes['harbour-front'] },
];
TERRAIN_TABLE.classes = CLASSES;
