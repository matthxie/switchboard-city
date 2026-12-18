// agentville.fantasy layout, the separate layout (LayoutInput.apart): every settlement on an island of its own, inside
// the area the engine gave it, with sea between the islands (an archipelago). Each island has its ring road, an uneven
// coast seeded by its name (coastOf), trees (the wild scatter grows on its grass), and a jetty in a small cove south of
// the town. Sandbars (isletsOf) lie in the water between islands. There are no roads between islands and no shared
// square or harbour. Pure in `input`.
import { ROAD, LAYOUT_GROUND, hash, noise, flood4, distance4, createRaster } from '#agentville/mod';
import { stampBlocks, ringRoads, PATH, STREET, RING, LAND } from './roads.js';
import { terrainAt } from './terrain-rule.js';
import { CLASSES } from '../terrain.js';
import { JETTY_ANCHORS } from '../venues.js';

const SHORE = CLASSES.find(c => c.name === 'shore').code;

/** Sea (tiles) round the archipelago in `bounds`, past the areas: with the coast inside each area, enough for the
 *  shallow water, no more (a bigger grid means bigger ground caches). */
export const ARCHIPELAGO_MARGIN = 6;
/** The jetty: PIER tiles long, 2 wide, in a cove COVE tiles wide cut south of the ring road. */
export const PIER = 3, COVE = 4;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The area a settlement owns: input.settlements[i].area from the engine, else its block grown by 4 tiles. */
const areaOf = s => s.area ?? { x: s.block.x - 4, y: s.block.y - 4, w: s.block.w + 8, h: s.block.h + 8 };

/** The jetty of a settlement: the pier's west column, the road row it leaves from, and the cove (inclusive). On a
 *  fixed plot (s.core) it leaves from the core's last row, so it stays put while the town grows: a 2-wide lane (lane)
 *  runs to it from the ring road. Else it leaves from the ring road itself. */
export function jettyOf(s) {
  const b = s.block, A = areaOf(s), C = s.core, cx = b.x + (b.w >> 1) - 1;
  const ring = b.y + b.h, foot = C ? C.y + C.h - 1 : ring;
  return { cx, foot, lane: foot > ring ? { y0: ring + 1, y1: foot } : null, cove: { x0: cx - 1, x1: cx + 2, y0: foot + 1, y1: A.y + A.h - 1 } };
}

// The coast: how far the land reaches from the ring box towards the area's edge, as a share of the room on that side,
// round the island (angle th). A few slow waves seeded by the name make headlands and bays; COAST_MIN keeps a beach.
const COAST = Object.freeze({ base: 0.55, waves: Object.freeze([[1, 0.16], [2, 0.2], [3, 0.15], [5, 0.08]]), grain: 0.3 });
const COAST_MIN = 1.5;   // tiles of land past the ring road, at the least
function coastOf(name) {
  const waves = COAST.waves.map(([k, amp], n) => { const h = hash(`coast:${name}:${n}`); return [k, amp * (0.6 + (h % 1000) / 2500), ((h >>> 10) % 1000) / 1000 * 2 * Math.PI]; });
  return th => { let f = COAST.base; for (const [k, amp, ph] of waves) f += amp * Math.sin(k * th + ph); return f; };
}

/** One island's land inside its area: the ring box (on a fixed plot, its core: so the coast never reads the town), then a reach to the area's edge that headlands and bays (coastOf)
 *  and a fine noise make uneven; the cove cut out, with land on both sides of the pier; specks dropped, lakes filled,
 *  one-tile spits removed (as the shared layout's land.js). Sets LAND and `land`. */
function islandOf(R, s, land) {
  const { at, flags: F } = R, b = s.block, A = areaOf(s), J = jettyOf(s), C = s.core, coast = coastOf(s.name);
  // the box the town stands in, inclusive: the ring box, or a fixed plot's core (then nothing here reads the block)
  const rx0 = C ? C.x : b.x - 1, ry0 = C ? C.y : b.y - 1, rx1 = C ? C.x + C.w - 1 : b.x + b.w, ry1 = C ? C.y + C.h - 1 : b.y + b.h;
  const ax0 = A.x, ay0 = A.y, ax1 = A.x + A.w - 1, ay1 = A.y + A.h - 1;
  const mx = (rx0 + rx1) / 2, my = (ry0 + ry1) / 2, hx = (rx1 - rx0) / 2 + 1, hy = (ry1 - ry0) / 2 + 1;
  const inCove = (x, y) => x >= J.cove.x0 && x <= J.cove.x1 && y >= J.cove.y0 && y <= J.cove.y1;
  // the cove's banks: land on both sides of the pier, out to its end
  const bank = (x, y) => y > J.foot && y <= J.foot + PIER && x >= J.cove.x0 - 2 && x <= J.cove.x1 + 2;
  const cand = new Uint8Array(R.n), seen = new Uint8Array(R.n), sea = new Uint8Array(R.n), order = [];
  for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) {
    if (inCove(x, y)) continue;
    const dx = x < rx0 ? rx0 - x : x > rx1 ? x - rx1 : 0, dy = y < ry0 ? ry0 - y : y > ry1 ? y - ry1 : 0;
    // the room from the ring box to the area's edge on this side, less half a tile so the edge row is rarely land
    const roomX = Math.max(0.5, (x < rx0 ? rx0 - ax0 : ax1 - rx1) - 0.5), roomY = Math.max(0.5, (y < ry0 ? ry0 - ay0 : ay1 - ry1) - 0.5);
    const d = Math.hypot(dx / roomX, dy / roomY), r = Math.hypot(dx, dy);
    const f = coast(Math.atan2((y - my) / hy, (x - mx) / hx)) + (noise(x, y, 3) - 0.5) * COAST.grain;
    if (d === 0 || r <= COAST_MIN || bank(x, y) || d <= Math.min(0.97, f)) cand[at(x, y)] = 1;
  }
  const s0 = at(C ? C.x : b.x, C ? C.y : b.y); seen[s0] = 1;
  flood4(R, [s0], seen, (x, y, j) => cand[j] === 1);
  // sea: every tile reachable from the area's rim without crossing land; anything else in the area is land (lakes)
  const q = [];
  for (let x = ax0 - 1; x <= ax1 + 1; x++) for (const y of [ay0 - 1, ay1 + 1]) { const i = at(x, y); if (i >= 0 && !sea[i]) { sea[i] = 1; q.push(i); } }
  for (let y = ay0; y <= ay1; y++) for (const x of [ax0 - 1, ax1 + 1]) { const i = at(x, y); if (i >= 0 && !sea[i]) { sea[i] = 1; q.push(i); } }
  flood4(R, q, sea, (x, y, j) => x >= ax0 - 1 && x <= ax1 + 1 && y >= ay0 - 1 && y <= ay1 + 1 && !seen[j]);
  const mine = new Uint8Array(R.n);
  for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) { const i = at(x, y); if (seen[i] || !sea[i]) { mine[i] = 1; order.push(i); } }
  for (let pass = 0; pass < 2; pass++) for (const i of order) {
    if (!mine[i]) continue;
    const x = R.x(i), y = R.y(i);
    if (x >= rx0 && x <= rx1 && y >= ry0 && y <= ry1) continue;
    let n = 0; for (const [a, c] of N4) { const j = at(x + a, y + c); if (j >= 0 && mine[j]) n++; }
    if (n <= 1) mine[i] = 0;
  }
  for (const i of order) if (mine[i]) { land[i] = 1; F[i] |= LAND; }
}

/** Islets: small sandbars in open water, decor only (no venue, no lot, nothing that moves). One may stand in each
 *  ISLET x ISLET cell of the world (a draw from the cell), where it keeps ISLET_SEA tiles of water from every other
 *  land, stands within ISLET_NEAR tiles of an island (between islands, not out in the open sea) and stays out of each
 *  jetty's lane to the south. A pure function of the land, so an islet stays while the islands near it stay. Sets
 *  `land` and `bar` (not LAND: no settlement owns it); returns how many tiles it set. */
export const ISLET = 7, ISLET_SEA = 3, ISLET_NEAR = 10;
function isletsOf(R, S, land, dist, bar) {
  const { at } = R, lanes = S.map(s => { const J = jettyOf(s); return { x0: J.cove.x0 - 4, x1: J.cove.x1 + 4, y0: J.foot }; });
  const inLane = (x, y) => lanes.some(l => x >= l.x0 && x <= l.x1 && y >= l.y0);
  const open = (x, y, r) => { const i = at(x, y); return i >= 0 && !land[i] && dist[i] > r + ISLET_SEA && dist[i] <= ISLET_NEAR && !inLane(x, y); };
  let n = 0;
  const gx0 = Math.floor(R.ox / ISLET), gy0 = Math.floor(R.oy / ISLET), gx1 = Math.floor((R.ox + R.w - 1) / ISLET), gy1 = Math.floor((R.oy + R.h - 1) / ISLET);
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const h = hash(`islet:${gx},${gy}`);
    if (h % 100 >= 50) continue;
    const r = (h >>> 8) % 3 === 0 ? 2 : 1, cx = gx * ISLET + 2 + (h >>> 12) % (ISLET - 4), cy = gy * ISLET + 2 + (h >>> 18) % (ISLET - 4);
    if (cx - r - 2 < R.ox || cy - r - 2 < R.oy || cx + r + 2 >= R.ox + R.w || cy + r + 2 >= R.oy + R.h) continue;
    if (!open(cx, cy, r) || !open(cx - r, cy, r - 1) || !open(cx + r, cy, r - 1) || !open(cx, cy - r, r - 1) || !open(cx, cy + r, r - 1)) continue;
    for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) {
      if (Math.hypot(x - cx, y - cy) > r + (noise(x, y, 2) - 0.5) * 0.9) continue;
      const i = at(x, y);
      if (i >= 0 && !land[i]) { land[i] = 1; bar[i] = 1; n++; }
    }
  }
  return n;
}

/** The separate layout as a step generator (layout/index.js runs it when input.apart). Returns the LayoutResult. */
export function* islandsSteps(input, paths) {
  const S = input.settlements, M = ARCHIPELAGO_MARGIN;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of S) { const A = areaOf(s); x0 = Math.min(x0, A.x); y0 = Math.min(y0, A.y); x1 = Math.max(x1, A.x + A.w); y1 = Math.max(y1, A.y + A.h); }
  const sq = input.square;
  x0 = Math.min(x0, sq.x); y0 = Math.min(y0, sq.y); x1 = Math.max(x1, sq.x + sq.w); y1 = Math.max(y1, sq.y + sq.h);
  const R = createRaster({ ox: x0 - M, oy: y0 - M, w: x1 - x0 + 2 * M, h: y1 - y0 + 2 * M });
  const G = { R, path: [], inBlock: new Int32Array(R.n).fill(-1) };
  stampBlocks(G, S, paths);
  ringRoads(G, S);
  // on a fixed plot, the 2-wide road from the ring road down to the jetty (a street, as the ring)
  for (const s of S) {
    const J = jettyOf(s);
    if (J.lane) for (let y = J.lane.y0; y <= J.lane.y1; y++) for (const x of [J.cx, J.cx + 1]) {
      const i = R.at(x, y); R.add(PATH, G.path, i); R.add(STREET, null, i); R.add(RING, null, i);
    }
  }
  yield;
  const land = new Uint8Array(R.n);
  for (const s of S) islandOf(R, s, land);
  yield;
  const seaDist = () => {
    const d = new Int8Array(R.n).fill(-1), q = [];
    for (let i = 0; i < R.n; i++) if (land[i]) { d[i] = 0; q.push(i); }
    distance4(R, q, d, 12);
    return { d, q };
  };
  let { d: dist, q: dq } = seaDist();
  const bar = new Uint8Array(R.n);   // islet tiles: all sand (a bar has no meadow)
  if (isletsOf(R, S, land, dist, bar)) ({ d: dist, q: dq } = seaDist());
  // wave glints: one in 8 tiles of the 3-tile ring (the shared layout takes one in 3). Many small islands have more
  // coast than one big one; the thinner ring keeps about as many glints as the shared town, so idle frames cost the same
  const waves = [];
  for (const i of dq) if (dist[i] === 3) { const x = R.x(i), y = R.y(i); if (hash(`${x},${y}`) % 8 === 0) waves.push([x, y]); }
  yield;
  const { n, at, flags: F } = R, inBlock = G.inBlock;
  const terrain = new Uint8Array(n), ground = new Uint8Array(n), road = new Uint8Array(n), lot = new Int8Array(n);
  const r = {
    isLand: (x, y) => { const t = at(x, y); return t >= 0 && land[t] === 1; },
    isPath: (x, y) => { const t = at(x, y); return t >= 0 && (F[t] & PATH) !== 0; },
    seaDist: (x, y) => { const t = at(x, y); return t >= 0 ? dist[t] : -1; },
  };
  for (let i = 0; i < n; i++) {
    const x = R.x(i), y = R.y(i);
    terrain[i] = bar[i] ? SHORE : terrainAt(r, x, y);
    if (inBlock[i] < 0 && (F[i] & RING)) { ground[i] = LAYOUT_GROUND.EDGE; road[i] = ROAD.STREET; }
  }
  // a jetty venue per island; ids from the settlement's name, so an island keeps its jetty when others come and go
  const venues = {}, used = new Set();
  for (const s of S) {
    const J = jettyOf(s);
    let id = `jetty-${hash(`jetty:${s.name}`).toString(36)}`;
    for (let k = 1; used.has(id); k++) id = `jetty-${hash(`jetty:${s.name}:${k}`).toString(36)}`;
    used.add(id);
    // owner: the jetty berths only this island's PRs; sea: the first row past the island's area (open water to moor in)
    // anchors: the anchorage slots (venues.js JETTY_ANCHORS) whose hull and the tile round it are clear of land and islets
    const sea = J.cove.y1 + 1, wet = (x, y) => { const i = R.at(x, y); return i < 0 || !land[i]; };
    const clear = ([dx, dy]) => { for (let y = sea + dy - 1; y <= sea + dy + 4; y++) for (let x = J.cx + dx - 1; x <= J.cx + dx + 1; x++) if (!wet(x, y)) return false; return true; };
    const anchors = JETTY_ANCHORS.flatMap((a, i) => (clear(a) ? [i] : []));
    venues[id] = { kind: 'jetty', rect: { x: J.cove.x0, y: J.cove.y0, w: COVE, h: PIER }, anchor: { tx: J.cx, ty: J.foot },
      data: { cx: J.cx, foot: J.foot, len: PIER, sea, anchors }, owner: s.name };
  }
  const bounds = { ox: R.ox, oy: R.oy, w: R.w, h: R.h };
  return {
    bounds,
    // the camera fit: every island's area
    focus: { ox: x0, oy: y0, w: x1 - x0, h: y1 - y0 },
    tiles: { ox: R.ox, oy: R.oy, w: R.w, h: R.h, terrain, ground, road, lot },
    outside: 0,   // deep sea
    venues,
    data: { town: [x0, y0, x1 - 1, y1 - 1], waves, islands: S.map(s => ({ name: s.name, area: { ...areaOf(s) } })) },
  };
}
