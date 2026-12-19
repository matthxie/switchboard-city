// The elevated monorail of a settlement (look only; index.js decor() and movers()). A closed line from one district edge
// through the core and round two more district edges, and a spur that ends at a terminus by the venue (port.js). The
// line runs over the roads and the free ground beside them; it never crosses a tile a static object stands on, nor a
// port tile, and a diagonal step needs both tiles beside it clear, so the beam passes between towers, never through one.
//
// Route: A* over (tile, heading of 8, straight steps since the last turn). A step turns at most 45 degrees, and a turn
// right after a turn costs more, so the line curves gently. The track is the quadratic B-spline of the tile centres: on each tile a
// curve from the middle of the edge (or corner) shared with the previous tile to the one shared with the next, with the
// tile centre as its control point. Each tile's piece is one `rail` decor object (v: the two directions, the pylon flag).
// Deterministic: the waypoints turn with a hash of the settlement's name; no clock, no randomness.
import { placeOf, terminal, venueOf } from './port.js';

/** Steps by heading: 0 E (+x), 1 SE, 2 S (+y), 3 SW, 4 W, 5 NW, 6 N, 7 NE. 8 = an end (the line stops at the centre). */
export const DIRS = Object.freeze([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(d => Object.freeze(d)));
export const END = 8, PYLON = 256;
const key = (x, y) => `${x},${y}`;
const dirOf = (a, b) => DIRS.findIndex(d => d[0] === b[0] - a[0] && d[1] === b[1] - a[1]);
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
const TURN = 0.6, TURN2 = 1.2, NEAR = 0.8, SPAN = 3;   // a 45-degree turn, one right after another, a tile beside the track; tiles between pylons

/** The rail variant of one tile: in = the heading towards the previous tile (END: none), out = towards the next. */
export const railV = (inD, outD, pylon) => (inD & 15) | ((outD & 15) << 4) | (pylon ? PYLON : 0);

/**
 * The quadratic B-spline of a tile path as points in float tiles (a tile's centre is (tx + .5, ty + .5)), `n` points a
 * tile. closed: the last tile joins the first, and the first point is not repeated at the end. Open: it starts and ends
 * at the centres of the end tiles.
 */
export function splineOf(tiles, closed, n = 8) {
  const P = tiles.map(([x, y]) => [x + 0.5, y + 0.5]), N = P.length, out = [];
  if (N < 2) return P;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let i = 0; i < N; i++) {
    const c = P[i];
    const a = closed || i > 0 ? mid(P[(i + N - 1) % N], c) : c;
    const b = closed || i < N - 1 ? mid(c, P[(i + 1) % N]) : c;
    for (let k = 0; k < n; k++) {
      const t = k / n, u = 1 - t;
      out.push([u * u * a[0] + 2 * t * u * c[0] + t * t * b[0], u * u * a[1] + 2 * t * u * c[1] + t * t * b[1]]);
    }
  }
  if (!closed) out.push(P[N - 1]);
  return out;
}

/** A* over (tile, heading, straight run 0..3). starts: [{ x, y, d, run, g, tag }]; goal(x, y, d, run) -> bool. */
function search(grid, starts, goal, h) {
  const { x0, y0, w, hgt, cost, free, avoid } = grid, corner = grid.side ?? free, S = w * hgt * 32;
  const g = new Float64Array(S).fill(Infinity), par = new Int32Array(S).fill(-1), tagOf = new Map();
  const id = (x, y, d, r) => ((((y - y0) * w + (x - x0)) * 8 + d) << 2) | r;
  const heap = [];
  const push = (f, s) => { heap.push([f, s]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] < f || (heap[p][0] === f && heap[p][1] <= s)) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        const lt = (a, b) => heap[a][0] < heap[b][0] || (heap[a][0] === heap[b][0] && heap[a][1] < heap[b][1]);
        if (l < heap.length && lt(l, m)) m = l;
        if (r < heap.length && lt(r, m)) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  for (const s of starts) {
    const k = id(s.x, s.y, s.d, s.run);
    if (s.g < g[k]) { g[k] = s.g; tagOf.set(k, s.tag); push(s.g + h(s.x, s.y), k); }
  }
  while (heap.length) {
    const [f, k] = pop();
    const r = k & 3, d = (k >> 2) & 7, cell = k >> 5, x = x0 + (cell % w), y = y0 + Math.floor(cell / w);
    if (f > g[k] + h(x, y) + 1e-9) continue;
    if (goal(x, y, d, r)) {
      const path = [];
      let q = k;
      for (;;) { const c = q >> 5; path.push([x0 + (c % w), y0 + Math.floor(c / w), (q >> 2) & 7]); if (par[q] < 0) break; q = par[q]; }
      path.reverse();
      return { path, tag: tagOf.get(q), cost: g[k] };
    }
    for (const nd of [d, (d + 7) & 7, (d + 1) & 7]) {
      const [dx, dy] = DIRS[nd], nx = x + dx, ny = y + dy;
      if (!free(nx, ny) || avoid.has(key(nx, ny))) continue;
      if (dx && dy && (!corner(x + dx, y) || !corner(x, y + dy) || avoid.has(key(x + dx, y)) || avoid.has(key(x, y + dy)))) continue;
      const nr = nd === d ? Math.min(3, r + 1) : 0, nk = id(nx, ny, nd, nr);
      const side = avoid.has(key(nx + 1, ny)) || avoid.has(key(nx - 1, ny)) || avoid.has(key(nx, ny + 1)) || avoid.has(key(nx, ny - 1));
      const ng = g[k] + (cost(nx, ny) + (side ? NEAR : 0)) * (dx && dy ? Math.SQRT2 : 1) + (nd === d ? 0 : r < 1 ? TURN2 : TURN);
      if (ng < g[nk] - 1e-9) { g[nk] = ng; par[nk] = k; push(ng + h(nx, ny), nk); }
    }
  }
  return null;
}

/** The route facts of a settlement (memoised per land and settlement). */
const memo = new WeakMap();
export function monorailOf(world, village, land, opts = {}) {
  let byV = memo.get(land);
  if (!byV) memo.set(land, byV = new WeakMap());
  if (byV.has(village)) return byV.get(village);
  let r = null;
  try { r = route(world, village, land, opts); } catch { r = null; }
  byV.set(village, r);
  return r;
}

function route(world, village, land, { tall = () => false } = {}) {
  const a = village?.area ?? village?.block, b = village?.block ?? a;
  if (!a || !b) return null;
  const place = placeOf(world, village);
  const port = terminal(world, village, land, place, new Set());
  let portTiles = port.tiles;
  if (!portTiles) {
    portTiles = new Set(port.quay);
    for (const o of port.out) for (let j = 0; j < (o.h ?? 1); j++) for (let i = 0; i < (o.w ?? 1); i++) portTiles.add(key(o.tx + i, o.ty + j));
  }
  // the terminal's freight way in (terminal.js): a straight run through its rail gate to the terminus platform; its
  // ground is paved, so the beam may pass there
  const rh = port.railhead ?? null, rhSet = new Set(rh ? rh.tiles.map(t => key(...t)) : []);
  const inArea = (x, y) => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;
  // where the beam may pass (it is elevated: over roads, creeks and low props, never a building or tall art), and where a
  // pylon or a platform may stand (clear ground)
  const free = (x, y) => inArea(x, y) && land.classAt(x, y) != null && (rhSet.has(key(x, y)) || (!tall(x, y) && !portTiles.has(key(x, y))));
  const ground = (x, y) => free(x, y) && !land.used(x, y) && !land.road(x, y) && !land.water(x, y);
  const byRoad = (x, y) => land.road(x + 1, y) || land.road(x - 1, y) || land.road(x, y + 1) || land.road(x, y - 1);
  const cost = (x, y) => (land.water(x, y) ? 5 : land.road(x, y) ? 1 : byRoad(x, y) ? 1.1 : 1.6);
  const avoid = new Set();
  // a diagonal step passes the corner of two tiles: neither may hold a building or tall art; the terminal's paved ground
  // (port tiles: its low props are cleared) is fine
  const side = (x, y) => free(x, y) || (inArea(x, y) && portTiles.has(key(x, y)));
  const grid = { x0: a.x, y0: a.y, w: a.w, hgt: a.h, cost, free, side, avoid };
  const oct = (x, y, tx, ty) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };

  // waypoints: the core, and three district edges turned by the settlement's hash
  const snap = (px, py) => {
    let best = null, bd = Infinity;
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
      if (!free(x, y) || cost(x, y) > 1) continue;
      const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      if (d < bd - 1e-9) { bd = d; best = [x, y]; }
    }
    return best;
  };
  const cx = place.cx, cy = place.cy, rx = b.w / 2, ry = b.h / 2, seed = fnv(String(village.name ?? ''));
  const legsFrom = (turn) => {
    const th = ((seed % 360) + turn) * Math.PI / 180, at = k => snap(cx + 0.72 * rx * Math.cos(th + k * 2.0944), cy + 0.72 * ry * Math.sin(th + k * 2.0944));
    return [at(0), snap(cx, cy), at(1), at(2)];
  };
  let loop = null;
  for (let turn = 0; turn < 360 && !loop; turn += 30) {
    const wp = legsFrom(turn);
    if (wp.some(p => !p) || new Set(wp.map(p => key(...p))).size < 4) continue;
    loop = closedLine(grid, wp, oct);
  }
  if (!loop) return null;
  const n = loop.length, loopSet = new Set(loop.map(p => key(...p)));
  const tdir = i => [dirOf(loop[(i + n - 1) % n], loop[i]), dirOf(loop[i], loop[(i + 1) % n])];   // arrive, leave
  const straightAt = i => { const [p, q] = tdir(i); return p === q; };

  // stations: a straight, orthogonal stretch of 4 tiles; the platform on clear ground beside its middle two
  const taken = new Set([...loopSet]);
  const stationAt = (tiles, i, closed) => {
    const m = tiles.length, T = j => tiles[closed ? (j + m) % m : j];
    if (!closed && (i < 1 || i + 2 > m - 1)) return null;
    const d = dirOf(T(i - 1), T(i));
    if (d < 0 || d & 1) return null;
    for (let j = i; j <= i + 2; j++) if (dirOf(T(j - 1), T(j)) !== d) return null;
    return platformBeside([T(i), T(i + 1)], d);
  };
  const platformBeside = (two, d) => {
    const alongX = d === 0 || d === 4;
    for (const side of [1, -1]) {
      const pl = two.map(([x, y]) => (alongX ? [x, y + side] : [x + side, y]));
      if (!pl.every(([x, y]) => ground(x, y) && !taken.has(key(x, y)))) continue;
      const xs = [...two, ...pl].map(p => p[0]), ys = [...two, ...pl].map(p => p[1]);
      return { model: 'station', tx: Math.min(...xs), ty: Math.min(...ys), w: 2, h: 2, dir: alongX ? 'x' : 'y', v: side < 0 ? 1 : 0, tiles: [...two, ...pl], platform: pl };
    }
    return null;
  };
  const stations = [], hold = s => { for (const p of s.tiles) taken.add(key(...p)); stations.push(s); };
  const arcGap = (i, j) => { const d = Math.abs(i - j) % n; return Math.min(d, n - d); };
  const cands = [];
  for (let i = 0; i < n; i++) { const s = stationAt(loop, i, true); if (s) cands.push({ i, s, r: Math.hypot(loop[i][0] + 1 - cx, loop[i][1] + 0.5 - cy) }); }
  const core = [...cands].sort((p, q) => p.r - q.r || p.i - q.i)[0];
  const at = [];
  if (core) { hold(core.s); at.push(core.i); }
  const edges = cands.filter(c => c.r >= 0.45 * Math.min(rx, ry)).sort((p, q) => q.r - p.r || p.i - q.i);
  const want = venueOf(world, village) || n < 60 ? 1 : 2;   // the port's terminus is the last one
  for (const c of edges) {
    if (at.length >= 1 + want) break;
    if (at.some(i => arcGap(i, c.i) < n / 5)) continue;
    const s = stationAt(loop, c.i, true);   // again: an earlier station may hold its platform now
    if (s) { hold(s); at.push(c.i); }
  }

  // the spur: from a straight loop tile away from the stations, to a terminus by the venue
  let spur = null, junction = null;
  const ven = venueOf(world, village);
  if (ven && stations.length < 4) {
    const starts = [];
    for (let i = 0; i < n; i++) {
      if (!straightAt(i) || at.some(j => arcGap(i, j) < 4)) continue;
      const [x, y] = loop[i], d = tdir(i)[0];
      for (const travel of [d, (d + 4) & 7]) for (const s of [(travel + 7) & 7, (travel + 1) & 7]) {
        const [dx, dy] = DIRS[s], nx = x + dx, ny = y + dy;
        if (!free(nx, ny) || loopSet.has(key(nx, ny)) || taken.has(key(nx, ny))) continue;
        if (dx && dy && (!side(x + dx, y) || !side(x, y + dy))) continue;
        starts.push({ x: nx, y: ny, d: s, run: 0, g: cost(nx, ny), tag: { i, travel } });
      }
    }
    for (const k of taken) avoid.add(k);
    const near = (x, y) => Math.max(Math.abs(x - ven.tx), Math.abs(y - ven.ty));
    const R = [6, 8, 10][place.size];
    // the terminus: 4 tiles in a row if it can (room for a shuttle), else 3, with the platform beside its last two
    const goal = minRun => (x, y, d, r) => {
      if (near(x, y) > R || d & 1 || r < minRun) return false;
      const [dx, dy] = DIRS[d];
      return !!platformBeside([[x - dx, y - dy], [x, y]], d);
    };
    const h = (x, y) => Math.max(0, near(x, y) - R);
    // into the terminal through its rail gate when it has one: join its run (before the terminus) heading about along it,
    // from outside the run
    if (rh) {
      const idx = new Map(rh.tiles.map((t, i) => [key(...t), i])), last = rh.tiles.length - 3, [gx, gy] = rh.tiles[0];
      const at = search(grid, starts, (x, y, d) => (idx.get(key(x, y)) ?? 99) <= last && ((d - rh.d + 9) & 7) <= 2, (x, y) => oct(x, y, gx, gy));
      const k = at ? idx.get(key(...at.path[at.path.length - 1])) : -1;
      if (at && at.path.slice(0, -1).every(([x, y]) => !idx.has(key(x, y)))) {
        avoid.clear();
        const J = loop[at.tag.i];
        spur = [J, ...at.path.map(([x, y]) => [x, y]), ...rh.tiles.slice(k + 1)];
        junction = { i: at.tag.i, travel: at.tag.travel };
        hold(rh.station);
        for (const p of spur) taken.add(key(...p));
      }
    }
    const res = spur ? null : starts.length ? search(grid, starts, goal(3), h) ?? search(grid, starts, goal(2), h) : null;
    avoid.clear();
    if (res) {
      const J = loop[res.tag.i];
      spur = [J, ...res.path.map(([x, y]) => [x, y])];
      junction = { i: res.tag.i, travel: res.tag.travel };
      const m = spur.length, [dx, dy] = DIRS[res.path[res.path.length - 1][2]];
      const s = platformBeside([[spur[m - 1][0] - dx, spur[m - 1][1] - dy], spur[m - 1]], res.path[res.path.length - 1][2]);
      if (s) hold(s);
      for (const p of spur) taken.add(key(...p));
    }
  }

  // the rail pieces, with a pylon every SPAN tiles where the ground under the beam is clear; over a road, a cantilever
  // pylon on clear ground beside it
  const stTiles = new Set(stations.flatMap(s => s.tiles.map(p => key(...p))));
  const pieces = [], pylons = [];
  const lay = (tiles, closed, inOf) => {
    let since = SPAN;
    tiles.forEach((p, i) => {
      const m = tiles.length;
      const prev = closed || i > 0 ? tiles[(i + m - 1) % m] : null, next = closed || i < m - 1 ? tiles[(i + 1) % m] : null;
      const inD = inOf?.(i) ?? (prev ? dirOf(p, prev) : END), outD = next ? dirOf(p, next) : END;
      since++;
      if (stTiles.has(key(...p))) since = 0;
      const pyl = since >= SPAN && ground(...p) && !stTiles.has(key(...p)) && inOf?.(i) == null;
      if (pyl) since = 0;
      else if (since > SPAN && inOf?.(i) == null && !stTiles.has(key(...p))) {
        for (const k of [2, 6, 0, 4]) {
          const q = [p[0] + DIRS[k][0], p[1] + DIRS[k][1]];
          if (k === inD || k === outD || !ground(...q) || taken.has(key(...q))) continue;
          taken.add(key(...q)); pylons.push({ tx: q[0], ty: q[1], v: (k + 4) & 7 }); since = 0;
          break;
        }
      }
      pieces.push({ tx: p[0], ty: p[1], v: railV(inD, outD, pyl) });
    });
  };
  lay(loop, true);
  if (spur) lay(spur, false, i => (i === 0 ? (junction.travel + 4) & 7 : null));
  // stops: the loop tiles whose stations the train halts at (a station's middle is the edge between tile i and i + 1)
  return { loop, spur, junction, stations, pieces, pylons, taken, stops: [...at] };
}

/** A closed line through the waypoints (in order, back to the first), or null. */
function closedLine(grid, wp, oct) {
  grid.avoid.clear();
  const out = [];
  let state = null, d0 = -1;
  for (let k = 0; k < wp.length; k++) {
    const [sx, sy] = wp[k], [tx, ty] = wp[(k + 1) % wp.length], last = k === wp.length - 1;
    const starts = state ? [{ ...state, g: 0 }] : [0, 1, 2, 3, 4, 5, 6, 7].map(d => ({ x: sx, y: sy, d, run: 3, g: 0 }));
    if (last) grid.avoid.delete(key(tx, ty));
    const res = search(grid, starts, (x, y, d, r) => x === tx && y === ty && (!last || ((d - d0 + 9) & 7) <= 2), (x, y) => oct(x, y, tx, ty));
    if (!res || res.path.length < 2) { grid.avoid.clear(); return null; }
    if (!state) d0 = res.path[1][2];
    for (let i = 0; i < res.path.length - 1; i++) { out.push([res.path[i][0], res.path[i][1]]); grid.avoid.add(key(res.path[i][0], res.path[i][1])); }
    const e = res.path[res.path.length - 1];
    state = { x: e[0], y: e[1], d: e[2], run: 0 };
    { let r = 0; for (let i = res.path.length - 1; i > 0 && res.path[i][2] === e[2] && r < 4; i--) r++; state.run = Math.max(0, Math.min(3, r - 1)); }
  }
  grid.avoid.clear();
  return out;
}
