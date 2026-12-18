// agentville.fantasy layout, the separate layout (LayoutInput.apart): every settlement on an island of its own, inside
// the area the engine gave it, with sea between the islands (an archipelago). Each island has its ring road, a shore,
// trees (the wild scatter grows on its grass), and a jetty in a small cove south of the town. There are no roads between
// islands and no shared square or harbour. Pure in `input`.
import { ROAD, LAYOUT_GROUND, hash, noise, flood4, distance4, createRaster } from '#agentville/mod';
import { stampBlocks, ringRoads, PATH, RING, LAND } from './roads.js';
import { terrainAt } from './terrain-rule.js';

/** Sea (tiles) round the archipelago in `bounds`: enough for the shore's shallow water, no more (a bigger grid means
 *  bigger ground caches). */
export const ARCHIPELAGO_MARGIN = 8;
/** The jetty: PIER tiles long, 2 wide, in a cove COVE tiles wide cut south of the ring road. */
export const PIER = 3, COVE = 4;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The area a settlement owns: input.settlements[i].area from the engine, else its block grown by 4 tiles. */
const areaOf = s => s.area ?? { x: s.block.x - 4, y: s.block.y - 4, w: s.block.w + 8, h: s.block.h + 8 };

/** The jetty of a settlement: the pier's west column, the ring-road row it leaves from, and the cove (inclusive). */
export function jettyOf(s) {
  const b = s.block, A = areaOf(s), cx = b.x + (b.w >> 1) - 1, foot = b.y + b.h;
  return { cx, foot, cove: { x0: cx - 1, x1: cx + 2, y0: foot + 1, y1: A.y + A.h - 1 } };
}

/** One island's land inside its area: the ring box, then a rounded, noisy reach to near the area's edge; the cove cut
 *  out; specks dropped, lakes filled, one-tile spits removed (as the shared layout's land.js). Sets LAND and `land`. */
function islandOf(R, s, land) {
  const { at, flags: F } = R, b = s.block, A = areaOf(s), J = jettyOf(s);
  const rx0 = b.x - 1, ry0 = b.y - 1, rx1 = b.x + b.w, ry1 = b.y + b.h;   // the ring box, inclusive
  const ax0 = A.x, ay0 = A.y, ax1 = A.x + A.w - 1, ay1 = A.y + A.h - 1;
  const inCove = (x, y) => x >= J.cove.x0 && x <= J.cove.x1 && y >= J.cove.y0 && y <= J.cove.y1;
  const cand = new Uint8Array(R.n), seen = new Uint8Array(R.n), sea = new Uint8Array(R.n), order = [];
  for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) {
    if (inCove(x, y)) continue;
    const dx = x < rx0 ? rx0 - x : x > rx1 ? x - rx1 : 0, dy = y < ry0 ? ry0 - y : y > ry1 ? y - ry1 : 0;
    // the room from the ring box to the area's edge on this side, less half a tile so the edge row is rarely land
    const roomX = Math.max(0.5, (x < rx0 ? rx0 - ax0 : ax1 - rx1) - 0.5), roomY = Math.max(0.5, (y < ry0 ? ry0 - ay0 : ay1 - ry1) - 0.5);
    const d = Math.hypot(dx / roomX, dy / roomY);
    if (d === 0 || d <= 1 - noise(x, y, 5) * 0.4) cand[at(x, y)] = 1;
  }
  const s0 = at(b.x, b.y); seen[s0] = 1;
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
  yield;
  const land = new Uint8Array(R.n);
  for (const s of S) islandOf(R, s, land);
  yield;
  const dist = new Int8Array(R.n).fill(-1), dq = [];
  for (let i = 0; i < R.n; i++) if (land[i]) { dist[i] = 0; dq.push(i); }
  distance4(R, dq, dist, 12);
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
    terrain[i] = terrainAt(r, x, y);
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
    venues[id] = { kind: 'jetty', rect: { x: J.cove.x0, y: J.cove.y0, w: COVE, h: PIER }, anchor: { tx: J.cx, ty: J.foot },
      data: { cx: J.cx, foot: J.foot, len: PIER, sea: J.cove.y1 + 1 }, owner: s.name };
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
