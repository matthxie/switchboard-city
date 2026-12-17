// Style pool: a small, curated, data-driven source of per-project looks (architecture, streets, folk).
// Pure: no DOM. The lists live in the world's skin (../skin.js `families`); this file only picks from them. Every
// component is picked by its own FNV-1a hash stream of the project key, from short per-family lists chosen so that any
// combination stays harmonious (pastoral fantasy Europe).
import { SKIN } from '../skin.js';

export const FAMILIES = SKIN.families.map(f => f.name);

// ---- hashing: FNV-1a (32-bit) with a final avalanche, one independent stream per component ----
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function stream(key, salt) {
  let h = fnv1a(salt + '\u0000' + key);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) deepFreeze(o[k]); }
  return o;
}

function build(family, ix, key, families = SKIN.families) {
  const P = families[family];
  const [r, w, t, p, l, v, g, k, h, a] = ix;
  const roof = P.roofs[r], wall = P.walls[w], trim = P.trims[t], pave = P.pavings[p];
  return deepFreeze({
    key,
    family, familyName: P.name,
    roof: { base: roof[0], ridge: roof[1] },
    wall: { base: wall[0], alt: wall[1] },
    trim: trim[0], shutter: trim[1], door: trim[2],
    window: P.windows[v],
    paving: { kind: pave[0], base: pave[1], joint: pave[2] },
    lamp: P.lamps[l],
    trees: P.trees[g].slice(),
    folk: { palettes: P.folk[k].map(x => x.slice()), hat: P.hats[h] },
    accent: P.accents[a],
  });
}

/** opts: { family?: number, skin?: a skin with `families` (default this world's SKIN) }. */
export function styleFor(projectKey, opts = {}) {
  const name = String(projectKey == null ? '' : projectKey);
  const families = opts?.skin?.families ?? SKIN.families;
  let family = opts && opts.family;
  if (!Number.isInteger(family) || family < 0 || family >= families.length) family = stream(name, 'family') % families.length;
  const P = families[family];
  const ix = [
    stream(name, 'roof') % P.roofs.length,
    stream(name, 'wall') % P.walls.length,
    stream(name, 'trim') % P.trims.length,
    stream(name, 'paving') % P.pavings.length,
    stream(name, 'lamp') % P.lamps.length,
    stream(name, 'window') % P.windows.length,
    stream(name, 'trees') % P.trees.length,
    stream(name, 'folk') % P.folk.length,
    stream(name, 'hat') % P.hats.length,
    stream(name, 'accent') % P.accents.length,
  ];
  const key = `f${family}.r${ix[0]}.w${ix[1]}.t${ix[2]}.p${ix[3]}.l${ix[4]}.v${ix[5]}.g${ix[6]}.k${ix[7]}.h${ix[8]}.a${ix[9]}`;
  return build(family, ix, key, families);
}

// Today's timber look: index 0 of every timber list (roof/wall/trim/paving match iso.js and ground-art.js).
export const STYLE_DEFAULT = build(0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'f0.default');
