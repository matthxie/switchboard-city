// agentville.fantasy skin: every colour and look choice of this world, in one plain data file. Nothing here moves a
// building, a road or a tree: the layout hooks (planning, lots, roads, terrain shape, scatter, venues) never read it.
// Change a value here and only the look changes. docs/skins.md says what a skin is and how to make one.
//
// Rules for this file:
//   - plain data only: strings, numbers, arrays and objects. No functions, no imports.
//   - colours are '#rrggbb'.
//   - keep the length of each list: the style code picks an entry by hash % length, so a shorter or longer list picks
//     other entries for the same project (still only a look change, never a layout change).
//
// The engine reads four keys itself: `terrain`, `classes`, `sea` and `light`. Every other key is read only by this
// world's own look code (style.js, art/looks.js, ground.js, events.js).

/**
 * @typedef {[string, string]} RoofPair        [base, ridge]
 * @typedef {[string, string]} WallPair        [base, alt]
 * @typedef {[string, string, string]} Trim    [trim, shutter, door]
 * @typedef {[string, string, string]} Paving  [painter kind 'cobble'|'flagstone'|'brick'|'earth', base, joint]
 * @typedef {[string, string, string]} Outfit  [shirt, trousers, accent]
 * @typedef {[string, number]} Weighted        [value, weight]
 * @typedef {object} Family                    one building family (index = the family number a project draws)
 * @property {string} name
 * @property {RoofPair[]} roofs
 * @property {WallPair[]} walls
 * @property {Trim[]} trims
 * @property {string[]} windows                'square' | 'small' | 'tall' | 'arched'
 * @property {Paving[]} pavings
 * @property {string[]} lamps                  'lantern' | 'post' | 'iron'
 * @property {string[][]} trees                3 tree shapes per set: 'round' | 'big' | 'pink' | 'pine' | 'birch' | 'cypress'
 * @property {Outfit[][]} folk                 sets of 4 outfits
 * @property {string[]} hats
 * @property {string[]} accents                the project's own accent (banners, the boss's cape)
 * @property {{ paving: Weighted[], pattern: string[], lamp: string[], tree: string[], headwear: string[], kerb: number,
 *   hedge: number, banner: { shape: Weighted[], motif: Weighted[] } }} streets   which street, people and banner looks the family allows
 * @typedef {object} FantasySkin
 * @property {Record<string, string>} terrain  ENGINE: flat ground colour per terrain type name (terrain.js)
 * @property {Record<string, string>} classes  ENGINE: colour per terrain class name (terrain.js CLASSES)
 * @property {string} sea                      ENGINE: the open sea behind the map (the renderer clear colour)
 * @property {{ veil: string, glow: string }} light   ENGINE: the night veil and the warm glow of lamps
 * @property {Family[]} families
 * @property {Array<{ base: string, ridge: string }>} accentRoofs   storybook roofs some houses of every family wear
 * @property {{ paving: Record<number, string[]>, lamp: Record<number, string> }} tiers   street material by tier (0 hamlet, 1 village)
 * @property {object} folk                     people: skin tones, hair, the subs' colours, fixed doll colours
 * @property {object} ground                   painted ground: water, quayside, countryside, flower beds
 * @property {{ dust: string, gold: string, cream: string, petals: string[] }} events   effect colours (merge, found, retire)
 */

const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };

/** @type {FantasySkin} */
export const SKIN = deepFreeze({
  // ---- read by the engine ----
  terrain: {
    grass: '#5f8a3c', street: '#8a8278', lane: '#8a7353', plaza: '#b4aa98', market: '#b89a6a', yard: '#9a7d52',
    field: '#c9a640', orchard: '#5f8a3c', garden: '#6f9a44', lawn: '#5f9e4a', pasture: '#6f8f44', water: '#3a7ab0',
    bridge: '#a39a8c', wall: '#7a746e', flowers: '#c97aa0',
  },
  classes: {
    'deep-sea': '#10305a', sea: '#1d5a8c', shore: '#d8c78a', grass: '#5f8a3c', 'forest-floor': '#2f5a2a', meadow: '#6a9a44',
    'bloom-meadow': '#74a04c', footpath: '#8d7a50', 'tall-grass': '#4f8238', 'drift-gold': '#8aa040', 'drift-rose': '#8f9a58',
    'drift-violet': '#7a9a60', beach: '#d8c78a', shallows: '#3f9cc4', 'coastal-sea': '#1d5a8c', 'harbour-front': '#d8c78a',
  },
  sea: '#1b4a7a',
  light: { veil: '#0e1232', glow: '#ffaa46' },

  // ---- read by this world's look code ----
  // Building families (style.js, classic/styles-pool.js). A project draws one family, then one entry of each list.
  families: [
    { // 0 timber
      name: 'timber',
      roofs: [['#a8543a', '#7d3b2a'], ['#8f4a38', '#6a3328'], ['#6f5a4c', '#4e3e34'], ['#9a6a40', '#6e4a2c']],
      walls: [['#ecdfc2', '#cf9d61'], ['#e2c987', '#d3a08a'], ['#9bb08d', '#e6d9bc'], ['#9fb0b8', '#eadfc8']],
      trims: [['#f3e7cd', '#4f7d4a', '#7a4a2a'], ['#6a4630', '#3f6f8f', '#3f6f8f'], ['#f6efdf', '#a8443c', '#6b4a8a']],
      windows: ['square', 'small'],
      pavings: [['cobble', '#8d8379', '#5f564d'], ['cobble', '#9a8f84', '#63594f'], ['flagstone', '#d2c7b2', '#9d927e']],
      lamps: ['lantern', 'post'],
      trees: [['round', 'big', 'pink'], ['big', 'round', 'pine'], ['round', 'birch', 'big']],
      folk: [
        [['#b75a42', '#5a4636', '#e9cc84'], ['#4f7d4a', '#6a5a46', '#f3e7cd'], ['#3f6f8f', '#4a4038', '#e9cc84'], ['#d9a08e', '#6b4a3a', '#fbf6ea']],
        [['#8a3f3f', '#4d4a5e', '#f3e7cd'], ['#c9a06a', '#5a4636', '#4f7d4a'], ['#6b4a8a', '#4a4038', '#e9cc84'], ['#e9cc84', '#6a5a46', '#b75a42']],
        [['#557a48', '#5a4636', '#f6efdf'], ['#a8443c', '#4a4038', '#f3e7cd'], ['#8eabc2', '#6b4a3a', '#cf9d61'], ['#d1a447', '#4d4a5e', '#8a3f3f']],
      ],
      hats: ['none', 'cap', 'hood'],
      accents: ['#c7623e', '#3f6f8f', '#8a3f3f', '#d1a447'],
      streets: {
        paving: [['cobble', 3], ['sett', 2]], pattern: ['running', 'random', 'herringbone'], lamp: ['ironlantern'], tree: ['oak', 'birch', 'apple'],
        headwear: ['cap', 'hood', 'kerchief', 'none'], kerb: 0.8, hedge: 0.6,
        banner: { shape: [['swallowtail', 3], ['pennant', 2], ['square', 1]], motif: [['plain', 2], ['chevron', 2], ['stripe', 2], ['cross', 1]] },
      },
    },
    { // 1 mediterranean
      name: 'mediterranean',
      roofs: [['#a8532f', '#7a3a22'], ['#9c5636', '#723f28'], ['#b4623a', '#85482b'], ['#8f4a30', '#683324']],
      walls: [['#efe6d2', '#c9b896'], ['#e6d9bb', '#cfae78'], ['#e3c895', '#efe6d2'], ['#eadac0', '#d4a995']],
      trims: [['#efe6d2', '#4a6f91', '#4a6f91'], ['#efe6d2', '#4f6f5c', '#4f6f5c'], ['#e6d9bb', '#4a6f91', '#7a5236'], ['#efe6d2', '#4f6f5c', '#4a6f91']],
      windows: ['arched', 'tall', 'square'],
      pavings: [['flagstone', '#d6c9ae', '#ab9e84'], ['cobble', '#cdbfa6', '#9f917a'], ['flagstone', '#d3c19c', '#a09070']],
      lamps: ['lantern', 'post', 'lantern', 'iron'],
      trees: [['cypress', 'round', 'pink'], ['cypress', 'cypress', 'round'], ['cypress', 'pine', 'round']],
      folk: [
        [['#f6efdf', '#7a5a3a', '#c4603a'], ['#3f6f9f', '#e6d7b8', '#e9b949'], ['#d9a08e', '#5a4636', '#f6efdf'], ['#e9cc84', '#4d4a5e', '#46705f']],
        [['#c4603a', '#e6d7b8', '#f6efdf'], ['#46705f', '#5a4636', '#e9cc84'], ['#f6efdf', '#3f6f9f', '#c4603a'], ['#b9a6cc', '#7a5a3a', '#f6efdf']],
        [['#e9b949', '#5a4636', '#3f6f9f'], ['#f6efdf', '#4d4a5e', '#d9a08e'], ['#8eabc2', '#e6d7b8', '#c4603a'], ['#a8443c', '#7a5a3a', '#f6efdf']],
      ],
      hats: ['straw', 'none', 'kerchief'],
      accents: ['#3f6f9f', '#46705f', '#c4603a', '#e9b949'],
      streets: {
        paving: [['flagstone', 3], ['sett', 2]], pattern: ['fan', 'running', 'random'], lamp: ['brassglobe'], tree: ['cypress', 'olive'],
        headwear: ['straw', 'kerchief', 'none', 'feather'], kerb: 0.5, hedge: 0.3,
        banner: { shape: [['pennant', 3], ['square', 2], ['swallowtail', 1]], motif: [['stripe', 3], ['plain', 2], ['chevron', 1], ['cross', 1]] },
      },
    },
    { // 2 stone
      name: 'stone',
      roofs: [['#5f5b62', '#443f48'], ['#585660', '#3d3b45'], ['#6a6258', '#4a4238'], ['#5c5560', '#403a44']],
      walls: [['#a89d88', '#8c8170'], ['#b3a283', '#968563'], ['#9d9588', '#827a6e'], ['#b0a58f', '#948a78']],
      trims: [['#d8d0c0', '#3d5f78', '#5a3a26'], ['#cfc8b8', '#4f6f5a', '#4a3a30'], ['#e0d9c8', '#7a3b2a', '#3d5f78']],
      windows: ['small', 'square', 'tall'],
      pavings: [['cobble', '#8d8379', '#5f564d'], ['cobble', '#837c78', '#575059'], ['flagstone', '#9a9690', '#6c6862']],
      lamps: ['lantern', 'post'],
      trees: [['pine', 'round', 'birch'], ['pine', 'big', 'round'], ['birch', 'pine', 'round']],
      folk: [
        [['#4d6a8a', '#4a4038', '#cfc8b8'], ['#6b5a7a', '#3d3842', '#d8d0c0'], ['#5a7a5a', '#4a4038', '#e9cc84'], ['#8a4a42', '#3f444e', '#d8d0c0']],
        [['#3d5f78', '#5a4636', '#e0d9c8'], ['#7a6a5a', '#3d3842', '#d1a447'], ['#556b5a', '#4a4038', '#cfc8b8'], ['#9aa0a8', '#4d5360', '#7a3b2a']],
        [['#6a4a5a', '#4a4038', '#e0d9c8'], ['#4f6f5a', '#3d3842', '#d8d0c0'], ['#8f9aa6', '#5a4636', '#a8443c'], ['#a8803c', '#3f444e', '#e0d9c8']],
      ],
      hats: ['hood', 'cap', 'none'],
      accents: ['#3d5f78', '#7a3b2a', '#4f6f5a', '#8a6fb0'],
      streets: {
        paving: [['flagstone', 3], ['sett', 3]], pattern: ['running', 'random', 'herringbone'], lamp: ['stonepillar'], tree: ['pine', 'birch'],
        headwear: ['hood', 'cap', 'none'], kerb: 0.9, hedge: 0.4,
        banner: { shape: [['swallowtail', 3], ['square', 2], ['pennant', 1]], motif: [['cross', 3], ['chevron', 2], ['plain', 2], ['stripe', 1]] },
      },
    },
    { // 3 alpine
      name: 'alpine',
      roofs: [['#6a4a38', '#4a3226'], ['#7a5a40', '#563c2a'], ['#5c4a40', '#3f322a'], ['#80623f', '#5c4430']],
      walls: [['#eadfca', '#5a3a26'], ['#e6d8b8', '#4d3322'], ['#ede3cf', '#6b4429'], ['#ddd0b0', '#583423']],
      trims: [['#a8443c', '#a8443c', '#5a3a26'], ['#c2503e', '#46705f', '#4d3322'], ['#a8443c', '#3f6f8f', '#6b4429']],
      windows: ['square', 'small'],
      pavings: [['earth', '#a68a62', '#7f6745'], ['flagstone', '#bdb5a2', '#8a8272'], ['earth', '#9c8458', '#7a6440']],
      lamps: ['post', 'lantern', 'lantern'],
      trees: [['pine', 'birch', 'round'], ['pine', 'pine', 'birch'], ['birch', 'pine', 'big']],
      folk: [
        [['#a8443c', '#4d3322', '#f6efdf'], ['#46705f', '#5a4636', '#e9cc84'], ['#f6efdf', '#4d3322', '#a8443c'], ['#3f6f8f', '#5a4636', '#f3e7cd']],
        [['#c2503e', '#583423', '#f6efdf'], ['#557a48', '#4d3322', '#e9cc84'], ['#e9cc84', '#5a4636', '#a8443c'], ['#6b4a8a', '#4d3322', '#f6efdf']],
        [['#8a3f3f', '#4a3226', '#f3e7cd'], ['#3d5f78', '#583423', '#e9cc84'], ['#d9a08e', '#4d3322', '#46705f'], ['#f3eadb', '#5a4636', '#c2503e']],
      ],
      hats: ['feather', 'cap', 'none'],
      accents: ['#a8443c', '#46705f', '#3f6f8f', '#d1a447'],
      streets: {
        paving: [['gravel', 3], ['cobble', 2]], pattern: ['random', 'running', 'fan'], lamp: ['woodpost'], tree: ['pine', 'larch'],
        headwear: ['hood', 'cap', 'feather', 'none'], kerb: 0.3, hedge: 0.7,
        banner: { shape: [['pennant', 3], ['swallowtail', 2], ['square', 1]], motif: [['chevron', 3], ['plain', 2], ['stripe', 1], ['cross', 2]] },
      },
    },
    { // 4 canal
      name: 'canal',
      roofs: [['#4e4f58', '#34353e'], ['#5a4a46', '#3c302c'], ['#464b56', '#2f333c'], ['#6a4a3c', '#4a3028']],
      walls: [['#a0583f', '#7f4634'], ['#93503a', '#b0694d'], ['#8a5c45', '#a0583f'], ['#a8664a', '#82503a']],
      trims: [['#e6dcc4', '#3a2e28', '#3a2e28'], ['#dcd2ba', '#2f4a4a', '#3a2e28'], ['#e6dcc4', '#3a2e28', '#2f4a4a']],
      windows: ['tall', 'square'],
      pavings: [['brick', '#a97455', '#6f5444'], ['brick', '#9c6448', '#665040'], ['brick', '#b58262', '#7a5c48']],
      lamps: ['lantern', 'post', 'lantern'],
      trees: [['birch', 'round', 'big'], ['round', 'birch', 'pine'], ['big', 'birch', 'round']],
      folk: [
        [['#26405a', '#4a4038', '#f6efdf'], ['#8a3f3f', '#3d2f2a', '#e9cc84'], ['#f3e7cd', '#26405a', '#a8553f'], ['#2f5f56', '#4a4038', '#f6efdf']],
        [['#3f6f8f', '#4a3a30', '#f6efdf'], ['#a8553f', '#3d2f2a', '#f3e7cd'], ['#e9cc84', '#26405a', '#2f5f56'], ['#5a4a6a', '#4a4038', '#f6efdf']],
        [['#2f5f56', '#3d2f2a', '#e9cc84'], ['#c9a06a', '#26405a', '#8a3f3f'], ['#f6efdf', '#4a3a30', '#3f6f8f'], ['#8a3f3f', '#4a4038', '#f3e7cd']],
      ],
      hats: ['cap', 'none', 'kerchief'],
      accents: ['#2f5f56', '#26405a', '#c7623e', '#d1a447'],
      streets: {
        paving: [['brick', 1]], pattern: ['herringbone', 'running'], lamp: ['ironlantern'], tree: ['willow', 'birch'],
        headwear: ['cap', 'kerchief', 'none', 'hood'], kerb: 0.9, hedge: 0.2,
        banner: { shape: [['square', 3], ['swallowtail', 2], ['pennant', 1]], motif: [['stripe', 3], ['cross', 2], ['plain', 1], ['chevron', 1]] },
      },
    },
    { // 5 thatch
      name: 'thatch',
      roofs: [['#c9a64a', '#9a7a30'], ['#b8965a', '#8a6a3c'], ['#d2b45c', '#a58a3c'], ['#a8884c', '#7a6030']],
      walls: [['#e6d8b8', '#d0ba8e'], ['#e0c382', '#e6d8b8'], ['#d9c8a0', '#c29a68'], ['#eadabc', '#d2b284']],
      trims: [['#6a4630', '#4f7d4a', '#7a4a2a'], ['#7a5a3a', '#8a5a7a', '#6a4630'], ['#6a4630', '#3f6f8f', '#8a3f3f']],
      windows: ['small', 'square'],
      pavings: [['earth', '#a68a62', '#7f6745'], ['earth', '#b39a6c', '#8b7249'], ['cobble', '#9a8f84', '#6a5f54']],
      lamps: ['lantern', 'post'],
      trees: [['round', 'pink', 'big'], ['pink', 'round', 'birch'], ['round', 'big', 'pink']],
      folk: [
        [['#e9cc84', '#6a5a46', '#b75a42'], ['#d9a08e', '#5a4636', '#f6efdf'], ['#93b088', '#6b4a3a', '#f3e7cd'], ['#f3e7cd', '#7a5a3a', '#4f7d4a']],
        [['#c9a06a', '#5a4636', '#a8443c'], ['#b9a6cc', '#6a5a46', '#f6efdf'], ['#8eabc2', '#6b4a3a', '#e9cc84'], ['#ecdfc2', '#7a5a3a', '#8a5a7a']],
        [['#a8443c', '#6a5a46', '#f3e7cd'], ['#a9cdb3', '#5a4636', '#d9a08e'], ['#e9cc84', '#6b4a3a', '#3f6f8f'], ['#d9a08e', '#7a5a3a', '#f6efdf']],
      ],
      hats: ['kerchief', 'straw', 'none'],
      accents: ['#a8443c', '#8a5a7a', '#4f7d4a', '#d1a447'],
      streets: {
        paving: [['earth', 3], ['gravel', 2]], pattern: ['random', 'running'], lamp: ['woodpost'], tree: ['apple', 'oak'],
        headwear: ['straw', 'kerchief', 'cap', 'none'], kerb: 0.1, hedge: 0.9,
        banner: { shape: [['pennant', 3], ['square', 2], ['swallowtail', 1]], motif: [['plain', 3], ['chevron', 1], ['stripe', 2], ['cross', 1]] },
      },
    },
  ],
  accentRoofs: [{ base: '#4f8f74', ridge: '#386a55' }, { base: '#4a6a96', ridge: '#344c6e' }, { base: '#86496a', ridge: '#62344e' }],
  // growth reads as materials: a hamlet has earth or gravel and wooden posts, a village gravel or cobble
  tiers: { paving: { 0: ['earth', 'gravel'], 1: ['gravel', 'cobble'] }, lamp: { 0: 'woodpost' } },
  folk: {
    skinTones: ['#f6d7bd', '#efc29f', '#e0a97d', '#c98f63', '#a9724b', '#8a5a3a', '#6b4430', '#fbe3cf'],   // a project draws 3
    hair: ['#3a2a20', '#6b4428', '#a8743c', '#d6b062', '#8a3f2a', '#d8d4cc', '#1f1a24'],
    subs: ['#3b5fa8', '#a8352f', '#c79a2e', '#3f7d4a', '#2c2a36', '#5f8a3a', '#6d7480', '#6a4a8a'],   // a sub's garb, by its parent
    subHair: '#2c2a36',
    boss: { robe: '#f0e4c8', trim: '#d1a447', trousers: '#5a4636' },
    // when a person has no settlement style
    fallback: {
      accent: '#c7623e',
      clothes: ['#b75a42', '#4f7d4a', '#3f6f8f', '#d9a08e'],
      palettes: [['#b75a42', '#5a4636', '#e9cc84'], ['#4f7d4a', '#6a5a46', '#f3e7cd'], ['#3f6f8f', '#4a4038', '#e9cc84'], ['#d9a08e', '#6b4a3a', '#fbf6ea']],
      skin: ['#f6d7bd', '#e0a97d', '#a9724b'],
    },
    doll: { apron: '#f3e7cd', straw: '#d9b865', plume: '#d6453d', crown: '#e8c04a', wood: '#b9854a', woodShade: '#7d5530', metal: '#aeb4bd', lamp: '#ffd86b', eye: '#1c1622' },
  },
  ground: {
    water: { deep: '#1b4a7a', mid: '#2a7fae', rim: '#4a9ac4' },
    quay: { cobble: ['#9a8c74', '#a89a80', '#887a64', '#746854'], verge: ['#5f8a3c', '#6c9844', '#507a34'], plank: ['#8a623a', '#7a5430', '#5c3e24'] },
    // the countryside between towns: 3 tones per terrain class (mid, light, dark)
    turf: {
      grass: ['#5f8a3c', '#689340', '#568036'], 'forest-floor': ['#2f5a2a', '#37632d', '#274e24'],
      meadow: ['#6a9a44', '#8ab856', '#4c7e34'], 'bloom-meadow': ['#70a048', '#8ab658', '#588c3c'],
      footpath: ['#a08858', '#b49c6a', '#867046'], 'tall-grass': ['#4c7e34', '#62943c', '#3a6a2c'],
      'drift-gold': ['#5e8c3a', '#729c42', '#4e7c32'], 'drift-rose': ['#5e8c3a', '#729c42', '#4e7c32'], 'drift-violet': ['#5e8c3a', '#729c42', '#4e7c32'],
    },
    drifts: { 'drift-gold': ['#f8d83c', '#fff08a', '#e8a820'], 'drift-rose': ['#f06a8c', '#ffb4c8', '#d8446c'], 'drift-violet': ['#a080f0', '#d0c0ff', '#7a5ad0'] },
    wildPetals: ['#f5cf4f', '#fbf6ea', '#ef93cc', '#9f7ff0', '#ec5f74'],
    tallGrass: { tip: '#8cc058', seed: '#d8c878' },
    pebble: '#b4a484',
    bed: { grass: ['#5f8a3c', '#6c9844', '#507a34'], petals: ['#ec5f74', '#f5cf4f', '#ef93cc', '#fbf6ea', '#9f7ff0'], heart: '#f3c24a' },
    // the island coast (ground.js coastPixels), from land to sea: the edge (kind 'sand': a beach, wet at the waterline;
    // 'rock': riprap and rubble), the foam line, the shallows (light to dark), and the rocks off headlands. `wall` is
    // the harbour front by the jetty (kind 'rock' only: a concrete quay top, its coping and the face that drops to the water)
    coast: {
      kind: 'sand',
      edge: ['#e4d49c', '#d8c78a', '#c9b578'], wet: ['#bba673', '#a8935f'], foam: ['#f6f3e6', '#cfe9ee'],
      shallow: ['#6cc0d6', '#4fa9cc', '#3a93c0'], rock: ['#8c867a', '#6c665c', '#b0aa9a'],
      wall: { top: ['#a8a294', '#98928a'], coping: '#e8e2d0', face: ['#5c574e', '#46423b'] },
    },
  },
  events: { dust: '#d8c8a8', gold: '#ffd23f', cream: '#f4efe4', petals: ['#f6a5c0', '#fff3b0', '#ffffff', '#b5e48c'] },
});
export default SKIN;
