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

const cls = name => CLASSES.find(c => c.name === name).code;
const SHORE = cls('shore'), DEEP = cls('deep-sea'), BEACH = cls('beach'), SHALLOWS = cls('shallows'), COAST_SEA = cls('coastal-sea'), FRONT = cls('harbour-front');
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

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

// The coast: a distance field from the box the town stands in (on a fixed plot, its core), out to a reach that a
// domain-warped value noise seeded by the name makes uneven (bays and headlands), less a few narrow coves. The noise reads
// the tile's place in its plot, not in the world, so an island's coast is a function of its name and plot size only.
// COAST.min keeps a beach past the box; the reach stops a tile short of the plot's edge. In the port zone (PORT tiles to
// each side of the jetty, south of the box) the coast is one straight edge PIER rows past the box, blended into the noise
// over PORT_BLEND tiles: the quay and its berths (and the cyberpunk terminal) need a clean edge and open water past it.
const COAST = Object.freeze({ min: 2.5, warp: 7, scales: Object.freeze([[19, 0.45], [9, 0.33], [4, 0.22]]), contrast: 5.5, grain: 0.35, coves: 3, coveWidth: 0.11 });
export const PORT = 23, PORT_BLEND = 8;
const unit = (h, k) => ((h >>> k) % 1000) / 1000;

/** The coast reach of a settlement: f(x, y) -> how far (tiles) the land reaches past the town box at that tile, and the
 *  boxes it reads. Pure in the settlement's name, plot and jetty. */
function coastOf(s) {
  const b = s.block, A = areaOf(s), J = jettyOf(s), C = s.core;
  // the box the town stands in, inclusive: the ring box, or a fixed plot's core (then nothing here reads the block)
  const rx0 = C ? C.x : b.x - 1, ry0 = C ? C.y : b.y - 1, rx1 = C ? C.x + C.w - 1 : b.x + b.w, ry1 = C ? C.y + C.h - 1 : b.y + b.h;
  const mx = (rx0 + rx1) / 2, my = (ry0 + ry1) / 2, hx = (rx1 - rx0) / 2 + 1, hy = (ry1 - ry0) / 2 + 1;
  const h = hash(`coast:${s.name}`), ox = 97 * (h % 997), oy = 89 * ((h >>> 10) % 991);
  // coves: narrow bays at angles drawn from the name, none in the port zone's arc (south of the box)
  const coves = [];
  for (let k = 0; coves.length < COAST.coves && k < 12; k++) {
    const c = hash(`cove:${s.name}:${k}`), th = unit(c, 0) * 2 * Math.PI - Math.PI;
    if (Math.abs(th - Math.PI / 2) < 0.9 || coves.some(o => Math.abs(Math.atan2(Math.sin(th - o.th), Math.cos(th - o.th))) < 0.8)) continue;
    coves.push({ th, depth: 0.55 + 0.4 * unit(c, 10), w: COAST.coveWidth * (0.6 + 0.8 * unit(c, 20)) });
  }
  const wsum = COAST.scales.reduce((a, [, w]) => a + w, 0);
  const reach = (x, y, room) => {
    const u = x - A.x + ox, v = y - A.y + oy;
    // domain warp: the sample point drifts with two slow noises, so bays curl and headlands lean
    const wu = u + COAST.warp * (noise(u + 311, v, 13) - 0.5) * 2, wv = v + COAST.warp * (noise(u, v + 173, 13) - 0.5) * 2;
    let f = 0;
    for (const [sc, w] of COAST.scales) f += w * noise(wu, wv, sc);
    // a soft clamp (tanh): a headland rounds off short of the plot's edge instead of running flat along it
    let t = 0.5 + 0.5 * Math.tanh((f / wsum - 0.5) * COAST.contrast);
    const th = Math.atan2((y - my) / hy, (x - mx) / hx);
    for (const c of coves) { const d = Math.atan2(Math.sin(th - c.th), Math.cos(th - c.th)) / c.w; t *= 1 - c.depth * Math.exp(-d * d); }
    let r = COAST.min + (room - COAST.min) * t;
    // the port zone: a straight edge PIER rows past the box, blended into the noise at its ends
    if (y > ry1) {
      const z = Math.min(1, Math.max(0, (Math.abs(x - (J.cx + 0.5)) - PORT) / PORT_BLEND));
      r = PIER + 0.5 + (r - PIER - 0.5) * z * z * (3 - 2 * z);
    }
    return r;
  };
  return { rx0, ry0, rx1, ry1, reach, inPort: (x, y) => y > ry1 && Math.abs(x - (J.cx + 0.5)) <= PORT + 2 };
}

/** One island's land inside its area: the town box, then the coast reach (coastOf) past it, with a fine grain so the
 *  tile edge is never a clean step; the cove cut out, with land on both sides of the pier; specks dropped, lakes filled,
 *  one-tile spits removed (as the shared layout's land.js). Sets LAND and `land`. */
function islandOf(R, s, land) {
  const { at, flags: F } = R, b = s.block, A = areaOf(s), J = jettyOf(s), C = s.core, K = coastOf(s);
  const { rx0, ry0, rx1, ry1 } = K;
  const ax0 = A.x, ay0 = A.y, ax1 = A.x + A.w - 1, ay1 = A.y + A.h - 1;
  const inCove = (x, y) => x >= J.cove.x0 && x <= J.cove.x1 && y >= J.cove.y0 && y <= J.cove.y1;
  // the cove's banks: land on both sides of the pier, out to its end
  const bank = (x, y) => y > J.foot && y <= J.foot + PIER && x >= J.cove.x0 - 2 && x <= J.cove.x1 + 2;
  const cand = new Uint8Array(R.n), seen = new Uint8Array(R.n), sea = new Uint8Array(R.n), order = [];
  for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) {
    if (inCove(x, y)) continue;
    const dx = x < rx0 ? rx0 - x : x > rx1 ? x - rx1 : 0, dy = y < ry0 ? ry0 - y : y > ry1 ? y - ry1 : 0;
    if (!dx && !dy) { cand[at(x, y)] = 1; continue; }
    // the room from the box to the area's edge on this side (the edge row stays water), the larger where two sides meet
    const roomX = dx ? (x < rx0 ? rx0 - ax0 : ax1 - rx1) - 1 : Infinity, roomY = dy ? (y < ry0 ? ry0 - ay0 : ay1 - ry1) - 1 : Infinity;
    const room = Math.max(COAST.min, Math.min(roomX, roomY));
    const e = Math.hypot(dx, dy) + (noise(x, y, 3) - 0.5) * COAST.grain;
    if (bank(x, y) || (x > ax0 && x < ax1 && y > ay0 && y < ay1 && e <= K.reach(x, y, room))) cand[at(x, y)] = 1;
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
 *  jetty's port zone (PORT tiles to each side, to the south). A pure function of the land, so an islet stays while
 *  the islands near it stay. Sets `land` and `bar` (not LAND: no settlement owns it); returns how many tiles it set. */
export const ISLET = 7, ISLET_SEA = 3, ISLET_NEAR = 10;
function isletsOf(R, S, land, dist, bar) {
  const { at } = R, lanes = S.map(s => { const J = jettyOf(s); return { x0: J.cx - PORT - 4, x1: J.cx + PORT + 5, y0: J.foot }; });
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

/** Offshore islets of an island: up to ISLE_TRIES draws from the name, each a small sandbar in its plot's water
 *  past the coast, ISLE_SEA tiles of water from any land, out of the port zone. Sets `land` and `bar`. */
const ISLE_TRIES = 8, ISLE_MAX = 2, ISLE_SEA = 4;
function offshoreOf(R, S, land, dist, bar) {
  const { at } = R;
  let n = 0;
  for (const s of S) {
    const A = areaOf(s), K = coastOf(s);
    for (let k = 0, put = 0; k < ISLE_TRIES && put < ISLE_MAX; k++) {
      const h = hash(`isle:${s.name}:${k}`), r = 1;
      const x = A.x + 2 + (h >>> 8) % (A.w - 4), y = A.y + 2 + (h >>> 18) % (A.h - 4);
      if (x >= K.rx0 - 4 && x <= K.rx1 + 4 && y >= K.ry0 - 4 && y <= K.ry1 + 4) continue;
      if (K.inPort(x, y) || K.inPort(x - 3, y) || K.inPort(x + 3, y)) continue;
      let ok = true;
      for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) {
        const i = at(x + dx, y + dy);
        ok = i >= 0 && !land[i] && (dist[i] < 0 || dist[i] > ISLE_SEA + r);
      }
      if (!ok) continue;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (r && Math.abs(dx) + Math.abs(dy) === 2 && (hash(`isle:${x + dx},${y + dy}`) & 1)) continue;
        const i = at(x + dx, y + dy); land[i] = 1; bar[i] = 1; n++;
      }
      put++;
    }
  }
  return n;
}

/** The coast classes of the separate layout over terrainAt's: every shore tile becomes beach, and the beach widens to
 *  1 to 3 tiles where a slow noise says so (never on a path nor in a town box); in the port zone the edge row is the
 *  harbour front and the beach stays one tile. The water takes bands by its distance to land (near Euclidean, so a band
 *  follows the coast round, not in tile steps) against slow noise, so each band's width varies: shallows, then the
 *  coastal sea, then the open water (deep-sea). */
const SHALLOW_W = [1, 2.4], SEA_W = [3.6, 2.4], SEA_MAX = 6;
function coastClasses(R, S, land, terrain, isPath) {
  const { at, n, w } = R, K = S.map(coastOf);
  const inBox = (x, y) => K.some(k => x >= k.rx0 && x <= k.rx1 && y >= k.ry0 && y <= k.ry1);
  const inPort = (x, y) => K.some(k => k.inPort(x, y));
  // tiles to the water, 8-way, over land (1: touches water)
  const wd = new Int8Array(n).fill(-1), q = [];
  for (let i = 0; i < n; i++) if (land[i]) for (const [a, c] of N8) { const j = at(R.x(i) + a, R.y(i) + c); if (j < 0 || !land[j]) { wd[i] = 1; q.push(i); break; } }
  for (let h = 0; h < q.length; h++) {
    const i = q[h]; if (wd[i] >= 3) continue;
    for (const [a, c] of N8) { const j = at(R.x(i) + a, R.y(i) + c); if (j >= 0 && land[j] && wd[j] < 0) { wd[j] = wd[i] + 1; q.push(j); } }
  }
  // water to land: a two-pass chamfer distance (steps 1 and 1.4), land at 0
  const ed = new Float32Array(n);
  for (let i = 0; i < n; i++) ed[i] = land[i] ? 0 : 99;
  const pass = (dirs, from, to, step) => {
    for (let i = from; i !== to; i += step) {
      if (!ed[i]) continue;
      const x = i % w, y = (i / w) | 0;
      for (const [a, c, d] of dirs) { const j = at(R.ox + x + a, R.oy + y + c); if (j >= 0 && ed[j] + d < ed[i]) ed[i] = ed[j] + d; }
    }
  };
  pass([[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]], 0, n, 1);
  pass([[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]], n - 1, -1, -1);
  for (let i = 0; i < n; i++) {
    const x = R.x(i), y = R.y(i);
    if (land[i]) {
      if (wd[i] < 0 || isPath(x, y) || (terrain[i] !== SHORE && inBox(x, y))) continue;
      const port = inPort(x, y), bw = port ? 1 : 1 + (noise(x + 41, y, 9) > 0.45 ? 1 : 0) + (noise(x, y + 67, 6) > 0.66 ? 1 : 0);
      if (terrain[i] === SHORE || wd[i] <= bw) terrain[i] = port && wd[i] === 1 ? FRONT : BEACH;
    } else if (ed[i] <= SHALLOW_W[0] + SHALLOW_W[1] * noise(x + 7, y + 3, 8)) terrain[i] = SHALLOWS;
    else if (ed[i] <= Math.min(SEA_MAX, SEA_W[0] + SEA_W[1] * noise(x + 19, y + 5, 11))) terrain[i] = COAST_SEA;
    else terrain[i] = DEEP;
  }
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
  if (isletsOf(R, S, land, dist, bar) + offshoreOf(R, S, land, dist, bar)) ({ d: dist, q: dq } = seaDist());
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
    terrain[i] = bar[i] ? BEACH : terrainAt(r, x, y);
    if (inBlock[i] < 0 && (F[i] & RING)) { ground[i] = LAYOUT_GROUND.EDGE; road[i] = ROAD.STREET; }
  }
  coastClasses(R, S, land, terrain, r.isPath);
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
