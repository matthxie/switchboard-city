// agentville.fantasy ground art (M6 P3): per-settlement paving at the true 32x16 tile. mod.ground.renderTile(code, nb, style).
// The classic paving looks (web/src/ground-art.js paintGround, imported, not forked) are painted top-down into a 16x16
// software buffer, then mapped onto the exact pixel diamond the engine ground uses (row r is 4r+2 px wide), so tiles
// partition the plane with no seams. Only paved codes (street, lane, plaza, market) with a paving style are drawn; every
// other tile returns null and the engine paints its flat colour as before.
//   colours: the skin's `ground` (skin.js), from nb.skin (the engine gives the tile's skin: its island's or the world's),
//   else this world's SKIN.
//   style: the project's StyleTuple (style.js) as a plain object, taken from `nb.style` (per-settlement, set by the chunk baker)
//   or from `style` itself when that is an object. A string style (the engine's 'default' | 'night' view style) draws nothing.
import { paintGround, GROUND_CODES } from './classic/ground-art.js';
import { PAINTER_KIND } from './style-rules.js';
import { SKIN } from './skin.js';
import { skinOr } from './style.js';

const { STREET, LANE, PLAZA, MARKET } = GROUND_CODES;
const PAVE_CODES = new Set([STREET, LANE, PLAZA, MARKET, 6, 13]);   // what ground-art counts as paved (yard, bridge too)
const TW = 32, TH = 16, SRC = 16;

const parseHex = c => {
  if (typeof c !== 'string' || c[0] !== '#') return null;
  const h = c.length === 4 ? c.slice(1).replace(/./g, m => m + m) : c.slice(1);
  if (h.length !== 6) return null;
  const n = parseInt(h, 16); return Number.isNaN(n) ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };

/** Effective classic painter kind: the street pattern picks the weave on hard paving; earth and gravel stay loose. */
function painterKind(s) {
  const mat = s.street?.paving, kind = PAINTER_KIND[mat] ?? s.paving?.kind;
  if (kind === 'earth') return 'earth';
  if (s.street?.pattern === 'herringbone') return 'brick';
  if (s.street?.pattern === 'fan') return 'cobble';
  return kind;
}

// ---- water and the venue quayside (M6 cove polish). Both are painted per pixel at the true 32x16 tile, no style needed.
// Water: the classic sea tones (world.js SEA_MID / SEA_DEEP), with an ordered-dither (Bayer 4x4) band across every
// deep/shallow boundary so the shoreline steps like classic's instead of cutting one straight line. Deterministic: the
// dither depends only on the pixel's place in its tile and on the four neighbours' terrain (nb.tn/te/ts/tw).
const VENUE_GROUND = 201;                       // LAYOUT_GROUND.VENUE (engine-reserved): a venue site's deck/yard ground
const T_DEEP = 0, T_SEA = 1, T_SHORE = 2, T_GRASS = 3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
// the coast's water classes (13 shallows, 14 coastal-sea; the separate layout only) are water too
const isWater = t => t === T_DEEP || t === T_SEA || t === 13 || t === 14;
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Visit every pixel of the 32x16 diamond: fn(x, y, a, b) with a, b in 0..1 along +tx (east) and +ty (south). */
function eachPixel(fn) {
  for (let r = 0; r < TH; r++) {
    const half = (r < TH / 2 ? 4 * r + 2 : 4 * (TH - 1 - r) + 2) / 2;
    for (let x = TW / 2 - half; x < TW / 2 + half; x++) {
      const dx = x + 0.5 - TW / 2, dy = r + 0.5;
      fn(x, r, Math.min(1, Math.max(0, (dx / 16 + dy / 8) / 2)), Math.min(1, Math.max(0, (dy / 8 - dx / 16) / 2)));
    }
  }
}
const put = (out, x, y, c) => { const i = (y * TW + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255; };
/** Distance (0..1) of the pixel to each tile side: [n, e, s, w]. */
const sides = (a, b) => [b, 1 - a, 1 - b, a];

/** Water tile: base tone by class, dithered toward the neighbour's tone near each side that differs, a pale rim where it meets land. */
function waterPixels(nb, T) {
  const { SEA_DEEP, SEA_MID, SEA_RIM } = T;
  const t = nb.terrain, base = t === T_DEEP ? SEA_DEEP : SEA_MID, nt = [nb.tn, nb.te, nb.ts, nb.tw];
  const out = new Uint8ClampedArray(TW * TH * 4);
  eachPixel((x, y, a, b) => {
    const d = sides(a, b);
    let col = base, pOther = 0, other = null, rim = 0;
    for (let k = 0; k < 4; k++) {
      const q = nt[k];
      if (isWater(q) && q !== t) { const p = Math.max(0, 0.62 - d[k] * 1.05); if (p > pOther) { pOther = p; other = q === T_DEEP ? SEA_DEEP : SEA_MID; } }
      else if (!isWater(q) && q >= 0 && t !== T_DEEP) rim = Math.max(rim, Math.max(0, 0.5 - d[k] * 1.3));
    }
    if (other && bayer(x, y) < pOther) col = other;
    if (rim > 0 && bayer(x + 2, y + 1) < rim) col = SEA_RIM;
    else if (t !== T_DEEP && col === SEA_MID && ((x * 7 + y * 13) & 31) === 0) col = mix3(SEA_MID, SEA_RIM, 0.6);   // sparse fixed glints
    put(out, x, y, col);
  });
  return out;
}

// Quayside: cobbled shingle (warm stone with pale pebbles and dark joints) that dithers into a grass verge where it meets
// grass and into plank where it meets water.
function quayPixels(nb, T) {
  const { COB, GRASS_V, PLANK } = T;
  const out = new Uint8ClampedArray(TW * TH * 4);
  const nt = [nb.tn, nb.te, nb.ts, nb.tw], ng = [nb.n, nb.e, nb.s, nb.w];
  const wet = isWater(nb.terrain);
  eachPixel((x, y, a, b) => {
    const d = sides(a, b);
    // cobble: a staggered course grid in tile-local screen px, a pebble tone per cell from a hash of its cell
    const row = y >> 1, off = (row & 1) * 3, cx = (x + off) >> 2;
    const cell = (cx * 73 + row * 151) & 7;
    let col = COB[cell === 0 ? 1 : cell === 5 ? 2 : 0];
    if ((x + off) % 4 === 3 || y % 2 === 1 && cell === 3) col = COB[3];
    if (wet) { const pl = (x + (y >> 2) * 5) % 8 === 7 ? PLANK[2] : PLANK[((y >> 1) + (x >> 3)) & 1]; col = pl; }
    let pv = 0;
    for (let k = 0; k < 4; k++) {
      const q = nt[k], g = ng[k];
      if (g === 0 && (q === T_GRASS || q === T_SHORE || q === 12 || q === 15)) pv = Math.max(pv, Math.max(0, 0.6 - d[k] * 1.2));
    }
    if (pv > 0 && bayer(x, y) < pv) col = GRASS_V[(x + y * 3) % 5 === 0 ? 1 : (x * 5 + y) % 7 === 0 ? 2 : 0];
    put(out, x, y, col);
  });
  return out;
}


// ---- the countryside (M7 dress): wild grass, forest floor, meadow, bloom meadow and footpath, painted per pixel with an ordered
// dither (Bayer) instead of one flat colour, so the gaps between blocks read as turf with tufts, flowers and trodden trails
// rather than bare slabs. Terrain classes come from terrain.js (5 meadow, 6 bloom-meadow, 7 footpath). Only (tx & 7, ty & 7)
// and the four neighbours' terrain matter, so a class has 64 looks per neighbourhood and the memo stays small. Deterministic.
const T_FOREST = 4, T_MEADOW = 5, T_BLOOM = 6, T_PATH = 7, T_TALL = 8, T_GOLD = 9, T_ROSE = 10, T_VIOLET = 11;
const COUNTRY = new Set([T_GRASS, T_FOREST, T_MEADOW, T_BLOOM, T_PATH, T_TALL, T_GOLD, T_ROSE, T_VIOLET]);
const CLASS_NAME = { [T_GRASS]: 'grass', [T_FOREST]: 'forest-floor', [T_MEADOW]: 'meadow', [T_BLOOM]: 'bloom-meadow', [T_PATH]: 'footpath',
  [T_TALL]: 'tall-grass', [T_GOLD]: 'drift-gold', [T_ROSE]: 'drift-rose', [T_VIOLET]: 'drift-violet' };
function countryPixels(nb, T) {
  const { TURF, DRIFT_SETS, WILD_PETALS, TALL_TIP, TALL_SEED, PEBBLE } = T;
  const t = nb.terrain, hx = Number.isFinite(nb.tx) ? nb.tx & 7 : 0, hy = Number.isFinite(nb.ty) ? nb.ty & 7 : 0;
  const tones = TURF[t], nt = [nb.tn, nb.te, nb.ts, nb.tw];
  const out = new Uint8ClampedArray(TW * TH * 4);
  eachPixel((x, y, a, b) => {
    const d = sides(a, b);
    // base: dithered between the class's mid and light tones (denser light on meadow), dark flecks for tufts
    const n = (x * 7 + y * 13 + hx * 5 + hy * 11) & 15;
    let col = tones[bayer(x + hx, y + hy * 2) < 0.34 ? 1 : n < 3 ? 2 : 0];
    // the edge toward a neighbour of another countryside class dithers into its tone (the soft edge, instead of a straight cut)
    let best = 0, other = null;
    for (let k = 0; k < 4; k++) {
      const q = nt[k];
      if (q === t || !COUNTRY.has(q)) continue;
      const p = Math.max(0, 0.55 - d[k] * 1.1);
      if (p > best) { best = p; other = TURF[q]; }
    }
    if (other && bayer(x + 2, y + 1) < best) col = other[0];
    put(out, x, y, col);
  });
  if (t === T_TALL) {   // long-grass blades: short light strokes with a dark foot, and a few seed heads
    const h = fnv(`tl|${hx},${hy}`);
    for (let i = 0; i < 7; i++) {
      const r = fnv(`t${i}|${hx},${hy}`), y = 3 + (r % 9), half = (y < 8 ? 4 * y + 2 : 4 * (15 - y) + 2) / 2, x = Math.floor(16 - half) + 2 + ((r >>> 8) % Math.max(1, Math.floor(2 * half) - 5));
      put(out, x, y, TURF[T_TALL][1]); put(out, x, y - 1, TALL_TIP); put(out, x, y + 1, TURF[T_TALL][2]);
      if ((r >>> 20) % 5 === 0) put(out, x + 1, y - 1, TALL_SEED);
    }
    void h;
  }
  if (DRIFT_SETS[t]) {   // a flower drift: a dense scatter of 2px blooms in one colour family, pale hearts
    const set = DRIFT_SETS[t];
    for (let i = 0; i < 18; i++) {
      const r = fnv(`d${i}|${t}|${hx},${hy}`), y = 2 + (r % 12), half = (y < 8 ? 4 * y + 2 : 4 * (15 - y) + 2) / 2, x = Math.floor(16 - half) + 1 + ((r >>> 8) % Math.max(1, Math.floor(2 * half) - 3));
      const c = set[(r >>> 16) % 3];
      put(out, x, y, c); put(out, x + 1, y, c); if (y > 0 && (r >>> 20) & 1) put(out, x, y - 1, set[1]);
    }
  }
  if (t === T_BLOOM || t === T_MEADOW) {
    const h = fnv(`wild|${t}|${hx},${hy}`), n = t === T_BLOOM ? 5 + (h & 3) : 1 + (h & 1);
    for (let i = 0; i < n; i++) {
      const r = fnv(`w${i}|${t}|${hx},${hy}`), y = 3 + (r % 10), half = (y < 8 ? 4 * y + 2 : 4 * (15 - y) + 2) / 2;
      const x = Math.floor(16 - half) + 2 + ((r >>> 8) % Math.max(1, Math.floor(2 * half) - 5));
      put(out, x, y, WILD_PETALS[(r >>> 16) % WILD_PETALS.length]);
      if (t === T_BLOOM || (r >>> 20) & 1) put(out, x + 1, y, WILD_PETALS[(r >>> 22) % WILD_PETALS.length]);
    }
  }
  if (t === T_PATH) {   // pale pebbles on the trodden earth
    const h = fnv(`pb|${hx},${hy}`);
    for (let i = 0; i < 3; i++) { const r = (h >>> (i * 8)) & 255, y = 4 + (r % 8), x = 10 + ((r >>> 3) % 12); if (out[(y * TW + x) * 4 + 3]) put(out, x, y, PEBBLE); }
  }
  return out;
}

// ---- the island coast (layout/islands.js writes beach, shallows, coastal-sea and harbour-front; the shared layout never
// does). Every tile with no ground code whose 3x3 holds one of those classes is painted from one height field, so the coast
// and the bands of water round it are smooth curves across tiles, not runs of tile steps: each class has a level (deep 0,
// sea 1, shallows 2, beach 3, other land 4); a tile corner takes the mean of the four tiles that meet there (marching
// squares); a pixel takes the bilinear mix of its tile's corners, plus a small value noise of the world pixel. The corners
// are shared and the noise runs on across tiles, so neighbours agree on every edge. From the sea to the land: the deep
// and the sea (one ordered-dither band between them), the shallows (lighter toward the coast), the foam line at the
// waterline, the edge (kind 'sand': wet then dry sand; 'rock': riprap), then the land (countryPixels). A harbour-front
// field (the corner means of that class) gives a 'rock' coast its quay top, coping and face. Rocks stand in the shallows
// here and there (a sparse noise). Deterministic: a pure function of the 3x3 classes and the tile's place (ground.exact).
const T_BEACH = 12, T_SHALLOWS = 13, T_COAST_SEA = 14, T_FRONT = 15;
const COAST_CLASSES = new Set([T_BEACH, T_SHALLOWS, T_COAST_SEA, T_FRONT]);
const LEVEL = c => (c === T_DEEP || c < 0 ? 0 : c === T_SEA || c === T_COAST_SEA ? 1 : c === T_SHALLOWS ? 2 : c === T_BEACH || c === T_FRONT || c === T_SHORE ? 3 : 4);
const nb9 = nb => [nb.tnw, nb.tn, nb.tne, nb.tw, nb.terrain, nb.te, nb.tsw, nb.ts, nb.tse];
/** True when the tile is painted as coast: no ground code, and a coast class in its 3x3; not when all of the 3x3 is sea
 *  (level 1: no band edge can reach it), which waterPixels paints as any open sea tile, shared by neighbourhood. */
const isCoast = (code, nb) => {
  if (code !== 0 || nb?.tnw === undefined) return false;
  const t9 = nb9(nb);
  return t9.some(c => COAST_CLASSES.has(c)) && !t9.every(c => c === T_SEA || c === T_COAST_SEA);
};
/** A coast tile whose art reads its place: one with land in its 3x3. The noise that bends the coast fades out below
 *  level 2 (NOISE_FROM), so the edges of the water bands are smooth curves with no noise, and a tile with only water in
 *  its 3x3 is a function of its classes, shared like any tile. */
const isExact = (code, nb) => isCoast(code, nb) && nb9(nb).some(c => LEVEL(c) >= 3);
const NOISE_FROM = 2, NOISE_RAMP = 0.4;
// integer lattice value noise (0..1), smooth, of world pixel coordinates
const latc = (x, y, s) => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(s, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** A value noise of seed s: (x, y) -> 0..1, smooth. It keeps its last lattice cell, as a tile's pixels walk a few cells. */
const vnoiseOf = s => {
  let cx = NaN, cy = NaN, a = 0, b = 0, c = 0, d = 0;
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    if (x0 !== cx || y0 !== cy) { cx = x0; cy = y0; a = latc(x0, y0, s); b = latc(x0 + 1, y0, s); c = latc(x0, y0 + 1, s); d = latc(x0 + 1, y0 + 1, s); }
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
};
const pick = (list, k) => list[Math.max(0, Math.min(list.length - 1, Math.floor(k * list.length)))];
// the corners of a 3x3 (row-major, nw first) in eachPixel's (a, b) frame: north (0, 0), east (1, 0), west (0, 1), south (1, 1)
const corners = v => [(v[0] + v[1] + v[3] + v[4]) / 4, (v[1] + v[2] + v[4] + v[5]) / 4, (v[3] + v[4] + v[6] + v[7]) / 4, (v[4] + v[5] + v[7] + v[8]) / 4];
const bil = (c, a, b) => c[0] * (1 - a) * (1 - b) + c[1] * a * (1 - b) + c[2] * (1 - a) * b + c[3] * a * b;

function coastPixels(nb, T, exact = true) {
  const C = T.COAST, t9 = nb9(nb), cl = corners(t9.map(LEVEL)), cf = corners(t9.map(c => (c === T_FRONT ? 1 : 0)));
  // the land under the land band: the tile's own countryside, or that of a land neighbour
  const landClass = COUNTRY.has(nb.terrain) ? nb.terrain : t9.find(c => COUNTRY.has(c)) ?? T_GRASS;
  const landNb = { ...nb, terrain: landClass };
  for (const k of ['tn', 'te', 'ts', 'tw']) if (!COUNTRY.has(landNb[k])) landNb[k] = landClass;
  let land = null;
  const out = new Uint8ClampedArray(TW * TH * 4);
  const rock = C.kind === 'rock', ox = (nb.tx - nb.ty) * 16 - 16, oy = (nb.tx + nb.ty) * 8;
  const glint = mix3(T.SEA_MID, T.SEA_RIM, 0.6);
  const n1 = vnoiseOf(1), n2 = vnoiseOf(2), n3 = vnoiseOf(3), n6 = vnoiseOf(6), n9 = vnoiseOf(9), n8 = vnoiseOf(8), n8b = vnoiseOf(8);
  eachPixel((x, y, a, b) => {
    // world pixel; noise in tile-space proportions (a screen pixel across is half a pixel down)
    const X = ox + x, Y = oy + y;
    const L0 = bil(cl, a, b), amp = Math.min(1, Math.max(0, (L0 - NOISE_FROM) / NOISE_RAMP));
    const L = exact && amp > 0 ? L0 + amp * ((n1(X / 18, Y / 9) - 0.5) * 0.55 + (n2(X / 6, Y / 3) - 0.5) * 0.22) : L0;
    const front = bil(cf, a, b) > 0.45, d = bayer(x, y);
    let col;
    if (L >= 3.5 + (d - 0.5) * 0.16) {
      land ??= countryPixels(landNb, T);
      const i = (y * TW + x) * 4;
      col = [land[i], land[i + 1], land[i + 2]];
    } else if (L >= 2.5) {
      const k = L - 2.5;   // 0 at the waterline .. 1 at the land
      if (rock && front) {   // the quay top: slabs in courses, the coping at the edge
        col = k < 0.1 ? C.wall.coping : pick(C.wall.top, latc(Math.floor((X + 2 * Y) / 8), Math.floor((2 * Y - X) / 8), 5));
      } else if (rock) {     // riprap: blocky stones on the tile grid's axes, dark joints, wet near the water
        const r = latc(Math.floor((X + 2 * Y) / 6), Math.floor((2 * Y - X) / 6), 7);
        const joint = ((X + 2 * Y) % 6 + 6) % 6 === 0 || ((2 * Y - X) % 6 + 6) % 6 === 0;
        col = k < 0.22 ? pick(C.wet, r) : joint ? C.rock[1] : pick(C.edge, r);
      } else {               // sand: wet at the waterline, then dry in soft drifts of three tones, a pebble now and then
        const g = n3(X / 5, Y / 2.5);
        col = k < 0.12 + (d - 0.5) * 0.08 ? C.wet[1] : k < 0.3 + (d - 0.5) * 0.12 ? C.wet[0] : g < 0.3 ? C.edge[2] : g > 0.72 ? C.edge[0] : C.edge[1];
        if (k > 0.3 && latc(X, Y, 4) < 0.02) col = C.rock[2];
      }
    } else {
      col = L0 < 0.5 + (d - 0.5) * 0.3 ? T.SEA_DEEP : ((x * 7 + y * 13) & 31) === 0 ? glint : T.SEA_MID;
      if (L >= 1.3) {
        const k = Math.min(1, (L - 1.3) / 1.2);   // 0 out to sea .. 1 at the waterline
        if (k > 0.17 || d < k / 0.17 * 0.5) col = k > 0.75 ? C.shallow[0] : k > 0.45 ? (d < (k - 0.45) / 0.3 ? C.shallow[0] : C.shallow[1]) : (d < (k - 0.17) / 0.28 ? C.shallow[1] : C.shallow[2]);
        // the face of the quay (a 'rock' harbour front) drops into the water; elsewhere the foam line
        if (rock && front && L >= 2.2) col = L >= 2.38 ? C.wall.face[0] : C.wall.face[1];
        else if (L >= 2.32 + (n6(X / 4, Y / 2) - 0.5) * 0.1) col = d < 0.75 ? C.foam[0] : C.foam[1];
        else if (exact && L >= 1.6 && !front && n9(X / 80, Y / 40) > 0.6) {
          // rocks: blobs of a small noise where a sparse one allows, lit on top, a ring of foam
          const m = n8(X / 6, Y / 3);
          if (m > 0.72) col = n8b(X / 6, (Y - 2) / 3) <= 0.72 ? C.rock[2] : m > 0.8 ? C.rock[0] : C.rock[1];
          else if (m > 0.67) col = C.foam[1];
        }
      }
    }
    put(out, x, y, col);
  });
  return out;
}

// Flower bed: a mown-grass base with a few dithered tufts, and 5 to 8 small blossoms (a 2px bloom, pale heart) scattered by a
// hash of the tile's place. Petal tones follow classic iso.js FLOWERS. Only (tx & 7, ty & 7) matters, so a bed has 64 looks.
const FLOWERS_CODE = GROUND_CODES.FLOWERS;
function flowerPixels(nb, T) {
  const { PETALS, BED, HEART } = T;
  const out = new Uint8ClampedArray(TW * TH * 4);
  const hx = Number.isFinite(nb?.tx) ? nb.tx & 7 : 0, hy = Number.isFinite(nb?.ty) ? nb.ty & 7 : 0;
  eachPixel((x, y) => put(out, x, y, BED[(x * 5 + y * 3) % 7 === 0 ? 2 : (x + y * 2) % 5 === 0 ? 1 : 0]));
  const h = fnv(`bloom|${hx},${hy}`), n = 5 + (h & 3);
  for (let i = 0; i < n; i++) {
    const r = fnv(`b${i}|${hx},${hy}`), y = 2 + (r % 12), half = (y < 8 ? 4 * y + 2 : 4 * (15 - y) + 2) / 2;
    const x = Math.floor(16 - half) + 1 + ((r >>> 8) % Math.max(1, Math.floor(2 * half) - 3));
    const col = PETALS[(r >>> 16) % PETALS.length];
    put(out, x, y, col); put(out, x + 1, y, col);
    if (y > 0) put(out, x, y - 1, HEART);
  }
  return out;
}

// ---- the skin's ground colours as RGB tables, worked out once per skin object
const rgbOf = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const TABLES = new WeakMap();
function tablesOf(skin) {
  let T = TABLES.get(skin);
  if (T) return T;
  const g = skin.ground, list = a => a.map(rgbOf), byCode = o => Object.fromEntries(Object.entries(CLASS_NAME).filter(([, n]) => o[n]).map(([c, n]) => [c, list(o[n])]));
  T = {
    SEA_DEEP: rgbOf(g.water.deep), SEA_MID: rgbOf(g.water.mid), SEA_RIM: rgbOf(g.water.rim),
    COB: list(g.quay.cobble), GRASS_V: list(g.quay.verge), PLANK: list(g.quay.plank),
    TURF: byCode(g.turf), DRIFT_SETS: byCode(g.drifts), WILD_PETALS: list(g.wildPetals),
    TALL_TIP: rgbOf(g.tallGrass.tip), TALL_SEED: rgbOf(g.tallGrass.seed), PEBBLE: rgbOf(g.pebble),
    PETALS: list(g.bed.petals), BED: list(g.bed.grass), HEART: rgbOf(g.bed.heart),
    COAST: { kind: g.coast.kind, edge: list(g.coast.edge), wet: list(g.coast.wet), foam: list(g.coast.foam), shallow: list(g.coast.shallow), rock: list(g.coast.rock),
      wall: { top: list(g.coast.wall.top), coping: rgbOf(g.coast.wall.coping), face: list(g.coast.wall.face) } },
  };
  TABLES.set(skin, T);
  return T;
}
// a short tag per skin for the tile memo ('' for this world's own SKIN, so its keys are unchanged)
const SKIN_TAG = new WeakMap();
let skinTags = 0;
const tagOf = skin => (skin === SKIN ? '' : SKIN_TAG.get(skin) ?? (SKIN_TAG.set(skin, `s${++skinTags}|`), SKIN_TAG.get(skin)));

/** The tile's pixels, { w: 32, h: 16, data: Uint8ClampedArray RGBA } or null when there is nothing to paint. Pure. */
export function tilePixels(code, nb, style) {
  const T = tablesOf(skinOr(nb?.skin));
  if (code === VENUE_GROUND) return { w: TW, h: TH, data: quayPixels(nb || {}, T) };
  if (isCoast(code, nb)) return { w: TW, h: TH, data: coastPixels(nb, T, isExact(code, nb)) };
  if (code === FLOWERS_CODE) return { w: TW, h: TH, data: flowerPixels(nb || {}, T) };
  if (code === 0 && isWater(nb?.terrain) && nb.tn !== undefined) return { w: TW, h: TH, data: waterPixels(nb, T) };
  if (code === 0 && COUNTRY.has(nb?.terrain) && nb.tn !== undefined) return { w: TW, h: TH, data: countryPixels(nb, T) };
  const s = nb?.style && typeof nb.style === 'object' ? nb.style : style && typeof style === 'object' ? style : null;
  const pv = s?.paving;
  if (!s || !pv || !PAVE_CODES.has(code) || code === 6 || code === 13 || !pv.base || !pv.joint) return null;
  const kind = painterKind(s);
  if (!kind) return null;
  const at = (a, b) => (a === 0 && b === -1 ? nb?.n : a === 1 && b === 0 ? nb?.e : a === 0 && b === 1 ? nb?.s : nb?.w) ?? 1;
  const hard = kind !== 'earth';
  const near = hard && s.street?.kerb === false ? (a, b) => { const c = at(a, b); return PAVE_CODES.has(c) ? c : STREET; } : at;
  const h = fnv(`${code}|${nb?.n},${nb?.e},${nb?.s},${nb?.w}|${pv.base}`);
  const tx = Number.isFinite(nb?.tx) ? nb.tx : h & 0xffff, ty = Number.isFinite(nb?.ty) ? nb.ty : (h >>> 16);

  const src = new Uint8ClampedArray(SRC * SRC * 4);
  const g = {
    fillStyle: '#000000',
    fillRect(x, y, w, hh) {
      const c = parseHex(this.fillStyle); if (!c) return;
      for (let yy = Math.max(0, y); yy < Math.min(SRC, y + hh); yy++) for (let xx = Math.max(0, x); xx < Math.min(SRC, x + w); xx++) {
        const i = (yy * SRC + xx) * 4; src[i] = c[0]; src[i + 1] = c[1]; src[i + 2] = c[2]; src[i + 3] = 255;
      }
    },
  };
  paintGround(g, code, tx, ty, 0, 0, near, { paving: { kind, base: pv.base, joint: pv.joint } });

  const out = new Uint8ClampedArray(TW * TH * 4);
  for (let r = 0; r < TH; r++) {
    const half = (r < TH / 2 ? 4 * r + 2 : 4 * (TH - 1 - r) + 2) / 2;
    for (let x = TW / 2 - half; x < TW / 2 + half; x++) {
      const dx = x + 0.5 - TW / 2, dy = r + 0.5, a = (dx / 16 + dy / 8) / 2, b = (dy / 8 - dx / 16) / 2;
      const sx = Math.min(SRC - 1, Math.max(0, Math.floor(a * SRC))), sy = Math.min(SRC - 1, Math.max(0, Math.floor(b * SRC)));
      const si = (sy * SRC + sx) * 4, di = (r * TW + x) * 4;
      out[di] = src[si]; out[di + 1] = src[si + 1]; out[di + 2] = src[si + 2]; out[di + 3] = src[si + 3];
    }
  }
  return { w: TW, h: TH, data: out };
}

const makeCanvas = (w, h) => {
  try {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  } catch { /* no canvas */ }
  return null;
};
const memo = new Map(), MEMO_MAX = 2048;
const bitmapOf = px => {
  if (!px) return null;
  const c = makeCanvas(px.w, px.h), x = c?.getContext?.('2d', { willReadFrequently: true });
  if (!x) return null;
  const id = x.createImageData(px.w, px.h); id.data.set(px.data); x.putImageData(id, 0, 0);
  return c;
};

/** mod.ground.renderTile: a 32x16 bitmap, or null (no canvas, nothing to paint). Memoised by what the pixels depend on. */
export function renderTile(code, nb, style) {
  const s = nb?.style && typeof nb.style === 'object' ? nb.style : style && typeof style === 'object' ? style : null;
  if (isExact(code, nb)) return bitmapOf(tilePixels(code, nb, style));   // one of a kind per place: not memoised here
  const bed = code === FLOWERS_CODE;
  const country = code === 0 && COUNTRY.has(nb?.terrain) && nb.tn !== undefined;
  const deepEdge = isCoast(code, nb);
  const plain = deepEdge || bed || country || code === VENUE_GROUND || (code === 0 && isWater(nb?.terrain) && nb.tn !== undefined);
  if (!s?.paving && !plain) return null;
  const k = tagOf(skinOr(nb?.skin)) + (deepEdge ? `o|${nb9(nb).map(LEVEL).join('')}` : bed ? `f|${(nb?.tx ?? 0) & 7},${(nb?.ty ?? 0) & 7}` : country ? `c|${nb.terrain}|${nb.tn},${nb.te},${nb.ts},${nb.tw}|${nb.tx & 7},${nb.ty & 7}` : plain ? `p${code}|${nb.terrain}|${nb.tn},${nb.te},${nb.ts},${nb.tw}|${nb.n},${nb.e},${nb.s},${nb.w}` : `${code}|${nb?.n},${nb?.e},${nb?.s},${nb?.w}|${nb?.tx ?? ''},${nb?.ty ?? ''}|${s.paving.kind},${s.paving.base},${s.paving.joint}|${s.street?.paving},${s.street?.pattern},${s.street?.kerb}`);
  if (memo.has(k)) { const v = memo.get(k); memo.delete(k); memo.set(k, v); return v; }
  const bmp = bitmapOf(tilePixels(code, nb, style));
  memo.set(k, bmp); if (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value);
  return bmp;
}

/** `reads`: the style fields renderTile draws; the engine keys its tile memo and chunk hash on only these. */
/** `exact`: the tiles whose art reads their exact place (the coast runs on across tiles); the engine memoises those per tile. */
export const ground = { renderTile, reads: ['paving', 'street'], exact: isExact };
export default ground;
