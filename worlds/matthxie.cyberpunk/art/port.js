// The look of a settlement's harbour and streets (look-only decor, see index.js decor()): a container terminal at its
// venue (terminal.js: quay, crane rails, container blocks, gates, breakwater; the quay cranes and the berth bays come with
// the hulls: craft.berth in index.js), and street lamps, shop neon and hover-car traffic along the roads. Sizes follow
// district.js: a neighbourhood gets a small terminal and a quiet street, a city a full one.
import { sizeOf } from './district.js';
import { terminalPlan, seaOf, landEndOf, bayReach } from './terminal.js';

const N = 1, E = 2, S = 4, W = 8;
const key = (x, y) => `${x},${y}`;

/** A settlement's geometry facts the decor needs: its size class, centre and the core distance of a tile. */
export function placeOf(world, village) {
  let homes = 0;
  for (const o of world?.objects?.values?.() ?? []) if (o.kind === 'building' && o.project === village.name) homes++;
  const b = village.block ?? village.area;
  const cx = Number.isFinite(village.cx) ? village.cx : b.x + b.w / 2, cy = Number.isFinite(village.cy) ? village.cy : b.y + b.h / 2;
  const core = (x, y) => Math.min(1, Math.max(Math.abs(x + 0.5 - cx) / (b.w / 2), Math.abs(y + 0.5 - cy) / (b.h / 2)));
  return { size: sizeOf({ tier: village.style?.tier ?? village.tier ?? 0, homes }), cx, cy, core };
}

/** The venue this settlement owns (its jetty or harbour), or null. */
export function venueOf(world, village) {
  const all = Array.isArray(world?.venues) ? world.venues : Object.values(world?.venues ?? {});
  return all.find(v => v && v.owner === village.name && Number.isFinite(v.tx)) ?? null;
}

const NEAR = 3;  // a row-0 bay lies 1 or 2 tiles of open water off the edge (quay.js QUAY_GAP + QUAY_SLIDE); row 1 lies further
/** The land the berth bays moor against: for every berth whose bay lies just off the edge (land within NEAR tiles
 *  landward of its end, over water), that land tile; returns the box round them and the venue anchor (one tile wider
 *  along the edge than the bay), or null. All the venue's berths count, held or not, so the quay is the same whatever the
 *  number of hulls. */
export function alongOf(ven, land) {
  let box = null;
  for (const b of Array.isArray(ven?.berths) ? ven.berths : []) {
    const f = seaOf(b), [dx, dy] = [[-1, 0], [0, -1], [1, 0], [0, 1]][f], r = 1 + bayReach(b).du;
    let [x, y] = landEndOf(b), hit = false;
    for (let k = 0; k < NEAR && !hit; k++) { x += dx; y += dy; hit = !land.water(x, y); }
    if (!hit) continue;
    const across = f & 1 ? [1, 0] : [0, 1];
    box ??= { x0: ven.tx, y0: ven.ty, x1: ven.tx, y1: ven.ty };
    box.x0 = Math.min(box.x0, x - across[0] * r); box.x1 = Math.max(box.x1, x + across[0] * r);
    box.y0 = Math.min(box.y0, y - across[1] * r); box.y1 = Math.max(box.y1, y + across[1] * r);
  }
  return box;
}

/**
 * The terminal round a venue. `taken` is the set of tiles decor already holds (it grows). Returns { out, quay, tiles,
 * built?, railhead, plan }: decor objects, the coast tiles drawn as quay (the seawall skips them), the water the quay is
 * built out over (land to the seawall), the tiles the monorail keeps off and the freight spur's way in (terminal.js), or for a venue with no bays at the edge a small yard round its anchor.
 */
export function terminal(world, village, land, place, taken) {
  const ven = venueOf(world, village);
  const p = ven ? terminalPlan(world, village, land, place, ven) : null;
  if (p) {
    for (const k of p.tiles) taken.add(k);
    return { out: p.out, quay: p.quay, built: p.built, tiles: p.tiles, railhead: p.railhead, plan: p };
  }
  return smallYard(world, village, land, place, taken, ven);
}

/** The yard of a venue without bays at the edge: a lit quay near it, a crane, a control tower and container stacks. */
function smallYard(world, village, land, place, taken, ven) {
  const out = [], quay = new Set();
  if (!ven) return { out, quay };
  const ax = ven.tx, ay = ven.ty, R = [5, 7, 9][place.size];
  const isFree = (x, y) => !land.water(x, y) && !land.used(x, y) && !land.road(x, y) && !taken.has(key(x, y)) && land.classAt(x, y) !== 'footpath';
  const maskAt = (x, y) => (land.water(x, y - 1) ? N : 0) | (land.water(x + 1, y) ? E : 0) | (land.water(x, y + 1) ? S : 0) | (land.water(x - 1, y) ? W : 0);
  // the lit quay: coast tiles near the venue, and the whole edge the berth bays moor along (alongOf)
  const edge = alongOf(ven, land);
  const lay = (x, y) => {
    if (quay.has(key(x, y)) || land.water(x, y)) return;
    const m = maskAt(x, y);
    if (m) { quay.add(key(x, y)); out.push({ model: 'quay', tx: x, ty: y, v: m, z: 2, floor: true }); }
  };
  for (let y = ay - R; y <= ay + R; y++) for (let x = ax - R; x <= ax + R; x++) if (Math.abs(x - ax) + Math.abs(y - ay) <= R + 2) lay(x, y);
  if (edge) for (let y = edge.y0; y <= edge.y1; y++) for (let x = edge.x0; x <= edge.x1; x++) lay(x, y);
  // land tiles by distance to the venue (ties by row, then column: deterministic)
  const near = [];
  for (let y = ay - R - 4; y <= ay + R + 4; y++) for (let x = ax - R - 4; x <= ax + R + 4; x++) if (isFree(x, y)) near.push([x, y, Math.hypot(x - ax, y - ay)]);
  near.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  const fits = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!isFree(x + i, y + j)) return false; return true; };
  const hold = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken.add(key(x + i, y + j)); };
  const place2 = (model, test, extra = {}) => {
    for (const [x, y] of near) if (test(x, y) && fits(x, y, 2, 2)) { hold(x, y, 2, 2); out.push({ model, tx: x, ty: y, w: 2, h: 2, z: 8, ...extra }); return true; }
    return false;
  };
  // gantry cranes on the quay (a 2x2 with water to its south), one per side of the jetty in a town or city
  const onQuay = (x, y) => land.water(x, y + 2) || land.water(x + 1, y + 2);
  place2('gantry', (x, y) => onQuay(x, y) && x < ax - 1, { dir: 'y' });
  if (place.size >= 1) place2('gantry', (x, y) => onQuay(x, y) && x > ax + 1, { dir: 'y' });
  place2('ctower', (x, y) => Math.hypot(x - ax, y - ay) >= 3);
  if (place.size >= 1) place2('vtol', (x, y) => Math.hypot(x - ax, y - ay) >= 3, { v: 1 });
  // container stacks fill the yard
  let n = [5, 9, 16][place.size];
  for (const [x, y] of near) {
    if (n <= 0) break;
    if (!isFree(x, y)) continue;
    hold(x, y, 1, 1); out.push({ model: 'containers', tx: x, ty: y, v: (x * 7 + y * 3) & 7, z: 8 }); n--;
  }
  return { out, quay };
}

/** Street lamps and shop neon beside the roads (brighter and denser toward the core), and hover-car traffic. */
export function streets(world, village, land, place, taken) {
  const out = [], a = village.area ?? village.block;
  const isFree = (x, y) => !land.water(x, y) && !land.used(x, y) && !land.road(x, y) && !taken.has(key(x, y));
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
    if (!land.road(x, y)) continue;
    const c = place.core(x, y), h = (x * 73856093) ^ (y * 19349663);
    const lamp = ((x + 2 * y) % 5 + 5) % 5 === 0, sign = c < 0.6 && ((h >>> 4) & 15) < Math.round(9 * (1 - c));
    if (!lamp && !sign) continue;
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy;
      if (!isFree(nx, ny)) continue;
      taken.add(key(nx, ny));
      out.push(lamp ? { model: 'streetlamp', tx: nx, ty: ny, v: (h >>> 8) & 7, z: 8 } : { model: 'neonsign', tx: nx, ty: ny, v: (h >>> 8) & 7, z: 8 });
      break;
    }
  }
  return out;
}

/** Straight road runs (longest first) as there-and-back car loops: [1, 3, 5] cars by size. */
export function traffic(village, land, place) {
  const a = village.area ?? village.block, runs = [];
  const scan = (horiz) => {
    const [n0, n1, m0, m1] = horiz ? [a.y, a.y + a.h, a.x, a.x + a.w] : [a.x, a.x + a.w, a.y, a.y + a.h];
    for (let n = n0; n < n1; n++) {
      let start = null;
      for (let m = m0; m <= m1; m++) {
        const r = m < m1 && (horiz ? land.road(m, n) : land.road(n, m));
        if (r && start === null) start = m;
        if (!r && start !== null) { if (m - start >= 6) runs.push({ horiz, n, m0: start, m1: m - 1, len: m - start }); start = null; }
      }
    }
  };
  scan(true); scan(false);
  runs.sort((p, q) => q.len - p.len || p.n - q.n || p.m0 - q.m0);
  const picked = [];
  for (const r of runs) {
    if (picked.length >= [1, 3, 5][place.size]) break;
    if (picked.some(p => p.horiz === r.horiz && Math.abs(p.n - r.n) < 3)) continue;   // not two on one street
    picked.push(r);
  }
  return picked.map((r, i) => {
    const fwd = [];
    for (let m = r.m0; m <= r.m1; m++) fwd.push(r.horiz ? [m, r.n] : [r.n, m]);
    return { id: `car${i}`, model: 'car', path: [...fwd, ...fwd.slice(1, -1).reverse()], speed: 2.4, cars: 1, z: 0, phase: i * 5.3 };
  });
}
