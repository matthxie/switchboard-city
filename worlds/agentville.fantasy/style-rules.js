// agentville.fantasy style vocabulary (design §5.4): the per-axis salts and the names each look axis may take. Data only.
// Which of them a family allows is look data in skin.js. Families are styles-pool's, in FAMILIES order:
// 0 timber, 1 mediterranean, 2 stone, 3 alpine, 4 canal, 5 thatch.

import { SKIN } from './skin.js';

/** One salt per axis: an axis draws from rng(hash(key) ^ salt), so adding or re-rolling one never moves another. */
export const AXIS_SALT = Object.freeze({
  paving: 0x9e3779b1, pattern: 0x85ebca6b, kerb: 0xc2b2ae35, hedge: 0x27d4eb2f, lamp: 0x165667b1, tree: 0xd3a2646c,
  skin: 0xfd7046c5, apron: 0xb55a4f09, headwear: 0x1b873593, bannerShape: 0xcc9e2d51, bannerMotif: 0xe6546b64,
  accentRoof: 0x2545f491,
});

export const PAVINGS = Object.freeze(['earth', 'gravel', 'cobble', 'flagstone', 'brick', 'sett']);
export const PATTERNS = Object.freeze(['running', 'herringbone', 'fan', 'random']);
export const LAMPS = Object.freeze(['woodpost', 'ironlantern', 'brassglobe', 'stonepillar']);
export const TREES = Object.freeze(['oak', 'birch', 'apple', 'cypress', 'olive', 'pine', 'larch', 'willow']);
export const HEADWEAR = Object.freeze(['none', 'hood', 'cap', 'straw', 'kerchief', 'feather']);
export const BANNER_SHAPES = Object.freeze(['swallowtail', 'pennant', 'square']);
export const BANNER_MOTIFS = Object.freeze(['plain', 'chevron', 'stripe', 'cross']);

// The per-family street, people and banner rows, the tier materials and the skin tones are look data: they live in the
// skin (skin.js families[].streets, tiers, folk.skinTones). These are this world's own values, kept for readers.
export const FAMILY_RULES = SKIN.families.map(f => f.streets);
export const TIER_PAVING = SKIN.tiers.paving;
export const TIER_LAMP = SKIN.tiers.lamp;
export const SKIN_POOL = SKIN.folk.skinTones;

/** styles-pool paving.kind the classic painter (ground-art.js) understands, by street material. */
export const PAINTER_KIND = Object.freeze({ earth: 'earth', gravel: 'earth', cobble: 'cobble', sett: 'cobble', flagstone: 'flagstone', brick: 'brick' });

/** Reserved badge fills (engine badges.js): roofs near these hues stay below ROOF_SAT_MAX. */
export const RESERVED_HUES = Object.freeze(['#f5a623', '#e5383b', '#9b5de5', '#2f9e5b', '#3d7be0']);
export const RESERVED_HUE_DIST = 18;
export const ROOF_SAT_MAX = 0.55;
