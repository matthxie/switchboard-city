// The harbour art builders (ships, piers, quay, lighthouse, ...), copied from Agentville's web/src/dock-art.js without its
// frame scene (createDockArt), which belongs to the classic renderer. Only harbourArt and HARBOUR_SHIPS are public.
import { T, ISO, isoP, isoInv, hash, ACCENT } from './base.js';

export const clampLevel = l => Math.min(5, Math.max(1, Math.round(+l) || 1));
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const DEMO = Q.get('dockdemo') === '1';
const DEMO_N = (n => (Number.isFinite(n) ? Math.max(0, Math.min(40, n)) : 3))(Number.parseInt(Q.get('prs') ?? '3', 10));
const DEMO_LV = clampLevel(Q.get('level') ?? 4);
const DEMO_TOTAL = (n => (Number.isFinite(n) ? Math.max(0, n) : 0))(Number.parseInt(Q.get('total') ?? '0', 10));

const DECK = 4, QZ = 6, BWZ = 8;   // heights: pier deck, quay, breakwater
const U = 26;                       // a berth unit along a pier (a dinghy takes 1, a sloop 2, a brig 3)
const PITCH = 112, PW = 32;         // finger pier spacing and width
const FRESH_MS = 10 * 60e3;         // a sail older than this when first seen isn't animated; a queued one waits at most this long
const STAGGER_MS = 6000;            // several sails at once cast off one by one, this far apart
const SHRINK_MS = 10 * 60e3;        // the harbour shrinks only after needing a smaller tier this long

export const SHIPS = {
  dinghy: { L: 26, half: 6, Z: 5, n: 1, crates: 1, spots: [[2.6, 16, 0]], mast: [0, 9.6, 27] },
  sloop: { L: 46, half: 9, Z: 8, n: 2, crates: 4, spots: [[-4, 30, 0], [4, 30, 0], [0, 37, 0], [0, 30, 1]], mast: [0, 22, 46] },
  cargo: { L: 72, half: 12, Z: 10, n: 3, crates: 6, spots: [[-4.5, 18.5, 0], [4.5, 18.5, 0], [-4.5, 26, 0], [4.5, 26, 0], [-4.5, 18.5, 1], [4.5, 26, 1]], mast: [0, 31, 62] },
};
/** A PR's boat by its size: small (< 50 lines) a dinghy, large (> 500 lines or > 20 files) a brig. */
export function shipClass(size) {
  if (!size || typeof size !== 'object') return 'sloop';
  const lines = (+size.additions || 0) + (+size.deletions || 0), files = +size.files || 0;
  return lines > 500 || files > 20 ? 'cargo' : lines < 50 ? 'dinghy' : 'sloop';
}

// ---------- tiers ----------
export const tierFor = n => (n <= 3 ? 1 : n <= 7 ? 2 : n <= 12 ? 3 : 4);
// The harbour's size follows the project's lifetime: PRs ever sailed (`data.total`) reach these tiers and it
// never shrinks. The PRs loading now can still grow it past that, and only decide how many berths are manned.
export const LIFETIME_TIER2 = 10, LIFETIME_TIER3 = 40, LIFETIME_TIER4 = 120;
export const tierForTotal = t => (t >= LIFETIME_TIER4 ? 4 : t >= LIFETIME_TIER3 ? 3 : t >= LIFETIME_TIER2 ? 2 : 1);
let held = { tier: 1, low: 0 };
/** The harbour's tier: the lifetime tier at least; the load's tier grows it at once and shrinks after SHRINK_MS. */
export function harbourTier(data, now = Date.now()) {
  const need = tierFor((data?.loading || []).length);
  if (need >= held.tier) held = { tier: need, low: 0 };
  else if (!held.low) held.low = now;
  else if (now - held.low > SHRINK_MS) held = { tier: need, low: 0 };
  return Math.max(held.tier, tierForTotal(+data?.total || 0));
}
export const resetHarbourTier = () => { held = { tier: 1, low: 0 }; };

// ---------- geometry ----------
const LAYOUT = [null, { piers: [0], units: 4 }, { piers: [-1, 0, 1], units: 4 }, { piers: [-2, -1, 0, 1], units: 5 }, { piers: [-2, -1, 0, 1, 2], units: 6 }];
const geoms = new Map();
/**
 * Where everything stands, in world px. D is the site from layout(): `cx` the main pier's west tile
 * column (under the town square), `foot` the shore row, `sea` the first water row. Piers point south;
 * each side of a pier is a lane of `units` berth units from `y0` (its quay end) outwards. A ship at a
 * slot { lane, u0, cls } lies along its lane, bow out to sea.
 */
export function harbourGeom(D, tier, level) {
  const tr = Math.min(4, Math.max(1, tier | 0 || 1)), lv = clampLevel(level), key = `${D.cx},${D.foot},${tr},${lv}`;
  if (geoms.has(key)) return geoms.get(key);
  const Lt = LAYOUT[tr], OX = D.cx * T, Yf = D.foot * T, Ys = D.sea * T, QF = Ys + 32, quay = tr >= 2;
  const y0 = quay ? QF + 4 : Ys + 6, Y1 = y0 + Lt.units * U;
  const piers = Lt.piers.map(k => ({ k, X0: OX + k * PITCH, X1: OX + k * PITCH + PW, Y0: quay ? QF : Yf + 2, Y1 }));
  const lanes = [];
  for (const p of piers) for (const side of [-1, 1]) {
    lanes.push({ id: `${p.k}${side < 0 ? 'w' : 'e'}`, pier: p, side, edge: side < 0 ? p.X0 - 7 : p.X1 + 7, walk: side < 0 ? p.X0 + 9 : p.X1 - 9, fair: side < 0 ? p.X0 - 40 : p.X1 + 40, y0, units: Lt.units });
  }
  lanes.sort((a, b) => Math.abs(a.pier.k) - Math.abs(b.pier.k) || a.pier.k - b.pier.k || a.side - b.side); // the main pier first
  const Xmin = piers[0].X0, Xmax = piers[piers.length - 1].X1;
  const G = { key, tier: tr, lv, D, OX, Yf, Ys, QF, QL: QF - 9, y0, Y1, piers, lanes, laneById: new Map(lanes.map(l => [l.id, l])), sheds: [], cranes: [], buoys: [], lamps: [] };
  if (quay) {
    G.quay = { x0: Xmin - 64, x1: Xmax + 64, y0: Yf + 4, y1: QF };
    G.yard = { x0: OX + 3 * T, y0: Yf - 3 * T + 3, x1: OX + 7 * T - 6, y1: Yf - 1 };
    G.yardTile = [D.cx + 3, D.foot - 1];
    G.yardPick = [(D.cx + 3) * T + 8, (D.foot - 1) * T + 8];
    G.cranes = (tr === 2 ? piers.filter(p => p.k) : piers).map(p => ({ bx: p.X0 + 10, by: y0 + 24, z0: DECK, tipX: p.X1 + 16 }));
  }
  if (tr >= 3) {
    const BL = Y1 + 26, yb = Y1 + 66, hw = 9, R = 44, xw = Xmin - 72, mouth = Xmax + 72, tip = mouth - 30, xe = mouth + 38;
    const arc = [];
    for (let i = 0; i <= 6; i++) { const a = Math.PI - (i / 6) * (Math.PI / 2); arc.push([xw + R + R * Math.cos(a), yb - R + R * Math.sin(a)]); }
    const segs = [...armSegs([[xw, QF - 4], ...arc, [tip, yb]], hw, 1), ...armSegs([[xe, QF - 4], [xe, yb + 4]], hw, -1)];
    G.bw = { BL, yb, hw, xw, mouth, tip, xe, segs, light: [tip, yb, BWZ + 48], beacon: [xe, yb + 6, BWZ + 18] };
    G.quay.x0 = xw - hw - 2; G.quay.x1 = xe + hw + 2;
    G.tugIdle = [tip - 74, yb - hw - 14];
    G.buoys = [[mouth - 24, yb + 38, 'r'], [mouth + 24, yb + 38, 'g'], [mouth - 30, yb + 96, 'r'], [mouth + 30, yb + 96, 'g']];
    G.anchor = [];
    for (let x = xw + 30; x < tip - 30; x += 46) G.anchor.push([x, yb + 70]);
  } else {
    const ay = Y1 + 66;
    G.anchor = [...piers.map(p => [p.X0 + 16, ay]), [Xmin - 96, ay], [Xmax + 96, ay - 8], [Xmin - 200, ay + 6], [Xmax + 200, ay]];
    if (quay) { const fairs = [...new Set(lanes.map(l => l.fair))].sort((a, b) => a - b); for (const x of fairs) G.buoys.push([x - 21, Y1 + 24, 'r'], [x + 21, Y1 + 24, 'g']); }
  }
  // The warehouses stand on the quay between the piers (not by the yard): one (the level's) at tier 2,
  // a row from tier 3. The west end of the quay gets one too.
  if (quay) {
    const gaps = [[G.quay.x0 + 4, Xmin - 12]];
    for (let i = 0; i + 1 < piers.length; i++) if (piers[i].k !== 0) gaps.push([piers[i].X1 + 9, piers[i + 1].X0 - 9]);
    const want = tr >= 3 ? gaps : lv >= 3 ? gaps.filter(g => g[0] > Xmin).slice(-1) : [];
    want.forEach(([a, b], i) => G.sheds.push({ r: [a, Yf + 5, b, QF - 19], z0: QZ, roof: i % ROOFS.length }));
    G.lamps.push([G.quay.x0 + 6, QF - 4, QZ], [OX - 8, QF - 4, QZ], [G.quay.x1 - 6, QF - 4, QZ]);
  }
  if (lv >= 2) for (const p of piers) { G.lamps.push([p.X0 + 3, p.Y1 - 4, DECK]); if (lv >= 5) G.lamps.push([p.X1 - 3, p.Y1 - 4, DECK]); }
  if (lv >= 5) G.flag = quay ? [OX - 18, Yf + 12, QZ] : [piers[0].X1 + 6, piers[0].Y0 + 8, 0];
  // Walkers stand on the quay (QZ), a pier deck (DECK) or the land (0).
  G.zAt = (x, y) => {
    const q = G.quay;
    if (q && x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1) return QZ;
    for (const p of piers) if (x >= p.X0 - 1 && x <= p.X1 + 1 && y >= p.Y0 && y <= p.Y1) return DECK;
    return 0;
  };
  geoms.set(key, G);
  return G;
}
/** The harbour for this data: its tier (with the hysteresis) and the data's lifetime level. */
export const harbourFor = (D, data, now = Date.now()) => harbourGeom(D, harbourTier(data, now), data?.level);

// A breakwater arm as quads along its centreline (each joint overlapped a little), `out` = which side is the sea.
function armSegs(pts, hw, out) {
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / len, dy = (by - ay) / len;
    const e = i + 2 < pts.length ? 2 : 0, s = i ? 2 : 0, nx = -dy * out, ny = dx * out; // n: towards the sea
    const A = [ax - dx * s, ay - dy * s], B = [bx + dx * e, by + dy * e];
    const quad = [[A[0] + nx * hw, A[1] + ny * hw], [B[0] + nx * hw, B[1] + ny * hw], [B[0] - nx * hw, B[1] - ny * hw], [A[0] - nx * hw, A[1] - ny * hw]];
    const xs = quad.map(p => p[0]), ys = quad.map(p => p[1]);
    segs.push({ quad, a: A, b: B, n: [nx, ny], len: len + s + e, fx0: Math.min(...xs), fy0: Math.min(...ys), fx1: Math.max(...xs), fy1: Math.max(...ys) });
  }
  return segs;
}

/** Where a slot's ship lies: its centre line x and its middle cy (it points south). */
export function slotPos(G, slot) {
  const l = G.laneById.get(slot.lane), S = SHIPS[slot.cls] || SHIPS.sloop;
  return l ? { x: l.edge + l.side * S.half, cy: l.y0 + (slot.u0 + S.n / 2) * U } : null;
}
/** Plain berth positions for the fallback renderer: the first n slots as sloops ({ x, y } stern). */
export function previewSlots(G, n) {
  const out = [];
  for (let u = 0; u + 2 <= (G.lanes[0]?.units || 0) && out.length < n; u += 2) for (const l of G.lanes) if (out.length < n) { const p = slotPos(G, { lane: l.id, u0: u, cls: 'sloop' }); out.push({ x: p.x, y: p.cy - 23 }); }
  return out;
}
/** The tiles the camera's "whole town" fit should include: the harbour at its current size. */
export function dockRect(D, G) {
  if (!G) return [D.cx - 3, D.foot - 3, D.cx + 4, D.sea + 4];
  const x0 = G.quay ? G.quay.x0 : G.piers[0].X0 - 48, x1 = G.quay ? G.quay.x1 : G.piers[G.piers.length - 1].X1 + 48, y1 = G.bw ? G.bw.yb + 18 : G.Y1 + 24;
  return [Math.floor(x0 / T), D.foot - 3, Math.floor(x1 / T), Math.floor(y1 / T)];
}

/** 0–1: checks passed (80%) and an approving review (20%); with no checks, it fills slowly from `since`. */
export function progress(p, now = Date.now()) {
  const c = p.checks || {}, n = (c.passed || 0) + (c.failed || 0) + (c.pending || 0);
  const base = n ? (c.passed || 0) / n : p.since ? Math.min(0.95, 1 - Math.exp(-Math.max(0, now - p.since) / 12e5)) : 0;
  return Math.min(1, base * 0.8 + (p.review === 'approved' ? 0.2 : 0));
}

// ---------- ?dockdemo=1 ----------
// `prs` PRs loading (default 3; `&prs=12` shows tier 3, `&prs=16` tier 4) at staggered progress, of mixed
// sizes, lifetime level `&level=` (default 4), and one sails every 20 s (the oldest, nearly full). It
// replaces S.dock for the whole page, so the click panel shows the same ships. Two in three belong to
// resting agents when there are any (so they walk crates down); the rest to nobody on the map (a
// townsperson walks theirs).
const BORN = Date.now();
const DEMO_SIZES = [{ additions: 14, deletions: 3, files: 1 }, { additions: 180, deletions: 40, files: 6 }, { additions: 920, deletions: 210, files: 31 }, { additions: 64, deletions: 12, files: 4 }, { additions: 22, deletions: 9, files: 2 }, { additions: 340, deletions: 120, files: 12 }, { additions: 610, deletions: 80, files: 18 }];
export const dockDemo = () => DEMO;
export function demoDock(now = Date.now(), resting = []) {
  const E = 20000, e = Math.floor(now / E), N = DEMO_N, repos = ['agentville', 'lighthouse', 'harbour'], names = ['Ada', 'Bo', 'Cy'];
  const owners = [...resting].sort((a, b) => String(a.id).localeCompare(String(b.id))).slice(0, 2);
  const m3 = n => ((n % 3) + 3) % 3;
  const pr = n => { const repo = repos[m3(n)], who = m3(n) ? owners[m3(n) - 1] : null, id = 400 + (((n % 600) + 600) % 600); return { id, repo, href: `https://github.com/demo/${repo}/pull/${id}`, agentId: who?.id ?? null, agentName: who?.name ?? names[m3(n)], size: DEMO_SIZES[((n % 7) + 7) % 7] }; };
  const loading = Array.from({ length: N }, (_, i) => {
    const n = e + i + 1, since = (n - N) * E, k = Math.min(1, Math.max(0, (now - since) / (N * E))), total = 6, passed = Math.min(total, Math.floor(k * 7));
    return { ...pr(n), state: 'open', checks: { passed, failed: 0, pending: total - passed }, review: k > 0.72 ? 'approved' : 'pending', since };
  });
  // Sails since the page opened are fresh (animated); older history is an hour old (shown in the panel only).
  const sailed = [0, 1, 2, 3, 4].map(i => { const n = e - i, at = n * E >= BORN ? n * E : BORN - 36e5 - i * 6e4; return { ...pr(n), at }; });
  return { loading, sailed, total: DEMO_TOTAL, level: DEMO_LV };
}
/** What the dock shows: the demo, or the server's `S.dock` (undefined while loading: an empty dock). */
export const dockData = S => (DEMO ? demoDock() : S.dock) || { loading: [], sailed: [], total: 0, level: 1 };
/** A short signature of what's at the dock, for the village's redraw-on-change check. */
export const dockSig = d => d ? [d.level, (d.loading || []).map(p => [p.href, p.checks?.passed, p.checks?.failed, p.checks?.pending, p.review, shipClass(p.size)]), (d.sailed || []).map(s => s.href)] : null;

// ---------- a tiny rasteriser ----------
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const INK = hex('#1d1233'), HL = hex('#eaf2ff'); // iso.js's outline; the selection white
let PS = 1; // projection scale: 1 = the classic ISO; the engine's harbour props pass 1.25 (true 32x16 tile) via harbourArt
const proj = (x, y, z) => [(x - y) * ISO * PS, (x + y) * ISO * PS / 2 - z];
const inv = (X, Y, z) => (PS === 1 ? isoInv(X, Y + z) : (([a, b]) => [(a + b) / 2, (b - a) / 2])([X / (ISO * PS), 2 * (Y + z) / (ISO * PS)]));
const rect = (x0, y0, x1, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
/**
 * Fill each op's polygon (world px corners, projected) in order, pixel centres only (no anti-aliasing).
 * `c` is a colour, or for a flat (horizontal) op a function of the world point (x, y) at height `z`;
 * `a` < 1 is a translucent shadow, kept under whatever is opaque. Then a 1px outline round the
 * opaque silhouette. Returns { img, ox, oy, w, h, data }: the image sits at (ox, oy) in view px.
 */
function rasterize(ops, ink) {
  const P = ops.map(o => o.pts.map(p => proj(...p)));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pts of P) for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1;
  const w = Math.ceil(x1) - x0 + 2, h = Math.ceil(y1) - y0 + 2, buf = new Uint8ClampedArray(w * h * 4);
  ops.forEach((o, n) => {
    const pts = P[n], fn = typeof o.c === 'function' ? o.c : null, fixed = fn ? null : typeof o.c === 'string' ? hex(o.c) : o.c, a = o.a ?? 1;
    const ya = Math.min(...pts.map(p => p[1])), yb = Math.max(...pts.map(p => p[1]));
    for (let r = Math.max(0, Math.floor(ya - y0) - 1); r <= Math.min(h - 1, Math.ceil(yb - y0)); r++) {
      const yc = y0 + r + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + (yc - ay) * (bx - ax) / (by - ay));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.max(0, Math.ceil(xs[i] - 0.5 - x0)); c <= Math.min(w - 1, Math.floor(xs[i + 1] - 0.5 - x0)); c++) {
        const j = (r * w + c) * 4;
        if (a < 1 && buf[j + 3]) continue;
        const col = fn ? fn(...inv(x0 + c + 0.5, yc, o.z ?? 0)) : fixed;
        if (!col) continue;
        const rgb = typeof col === 'string' ? hex(col) : col;
        buf[j] = rgb[0]; buf[j + 1] = rgb[1]; buf[j + 2] = rgb[2]; buf[j + 3] = Math.round(255 * a);
      }
    }
  });
  if (ink) {
    const src = buf.slice(), solid = (c, r) => c >= 0 && r >= 0 && c < w && r < h && src[(r * w + c) * 4 + 3] === 255;
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      if (solid(c, r) || !(solid(c - 1, r) || solid(c + 1, r) || solid(c, r - 1) || solid(c, r + 1))) continue;
      const j = (r * w + c) * 4; buf[j] = ink[0]; buf[j + 1] = ink[1]; buf[j + 2] = ink[2]; buf[j + 3] = 255;
    }
  }
  let img = null;
  if (typeof document !== 'undefined') { img = document.createElement('canvas'); img.width = w; img.height = h; img.getContext('2d').putImageData(new ImageData(buf, w, h), 0, 0); }
  return { img, ox: x0, oy: y0, w, h, data: buf };
}
/** A box's three faces the viewer (from the south-east) can see: east, south, top. */
function box(ops, x0, y0, z0, x1, y1, z1, top, south, east) {
  ops.push({ pts: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], c: east });
  ops.push({ pts: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], c: south });
  ops.push({ pts: rect(x0, y0, x1, y1, z1), c: top, z: z1 });
}
const C3 = c => [c[0], c[1], c[2]];
/** A square pyramid roof's two visible faces (south, east) over (x0, y0)–(x1, y1) at z, apex at za. */
function pyramid(ops, x0, y0, x1, y1, z, za, south, east) {
  const ap = [(x0 + x1) / 2, (y0 + y1) / 2, za];
  ops.push({ pts: [[x0, y1, z], [x1, y1, z], ap], c: south });
  ops.push({ pts: [[x1, y0, z], [x1, y1, z], ap], c: east });
}

// ---------- palette (iso.js's woods and stone, hue-shifted shadows) ----------
const SHADOW = '#141e32';
const PLANK = ['#b98a5a', '#a97c4e', '#c29465'].map(hex), SEAM = hex('#6e4a30'), TRIM = hex('#8a5e3a'), NAIL = hex('#4e3426');
const WOOD = ['#8a5e3a', '#6e4a30'], POST = ['#7a5236', '#5e3d27', '#4a3020'], IRON = ['#6a6874', '#4a4856', '#3a3846'];
const STONE = ['#b8b0a2', '#a39a8c', '#8a8276'], FLAGS = ['#bdb5a6', '#b3ab9c', '#c4bcad', '#aea595'].map(hex), MORTAR = hex('#8f8678'), KERB = hex('#cfc8b9');
const COBBLE = ['#9c9384', '#8f8778', '#a69d8e'].map(hex), ALGAE = '#4d5e4e', STONE_M = '#7c7468';
const HULL = ['#6a4630', '#563824'], CABIN = ['#e3d2a8', '#bfa77e'], ROOF = ['#b5523b', '#8e3d33'];
const ROOFS = [['#b5523b', '#8e3d33'], ['#3f6b8c', '#2e5069'], ['#6b8a3f', '#4f6a2c'], ['#8c5a9a', '#6a4276'], ['#c08a3e', '#966a2c']];
const SHIPDECK = ['#c8975f', '#bb8a55'].map(hex), DSEAM = hex('#7a4f2e'), RAIL = hex('#8a5a36'), FLOOR = hex('#5e3d27'), THWART = hex('#b08050'), HATCH = hex('#4a3020'), HATCH_L = hex('#6a4630');
const GLASS = '#3d5687', SAIL = '#f3ead2', SAIL_SH = '#d9caa4', MAST = ['#7a5236', '#6a4630', '#563824'];
const shade = (c, k) => { const a = hex(c), s = hex('#2a1c4a'); return a.map((v, i) => Math.round(v + (s[i] - v) * k)); };
const BUOY = { r: ['#d8433a', '#b0352e', '#8e2a25'], g: ['#3a9a55', '#2e7a44', '#235e35'] };
const LIGHT = { r: '#ff6a5a', g: '#7dff9a' };

// ---------- the harbour's ground: jetty, or quay + finger piers + crate yard ----------
function planks(X0, Y0, X1, pitch = 5, seam = 1.3) { // a seam >1 view px wide never drops a pixel
  return (x, y) => {
    const u = x - X0, v = y - Y0, m = ((v % pitch) + pitch) % pitch;
    if (u < 1.2 || u > X1 - X0 - 1.2) return TRIM;
    if (m < seam) return SEAM;
    if (((u > 3 && u < 4.4) || (u > X1 - X0 - 4.4 && u < X1 - X0 - 3)) && m > seam + 0.6 && m < seam + 2) return NAIL;
    return PLANK[hash(Math.floor(v / pitch) * 31 + X0) % 3];
  };
}
function pierOps(ops, p, G) {
  const { X0, X1, Y0, Y1 } = p;
  box(ops, X0, Y0, 1, X1, Y1, DECK, planks(X0, Y0, X1), WOOD[0], WOOD[1]);
  // Pilings every 24 px down each side and at the end, poking a little above the deck.
  const posts = [];
  for (let y = Y0 + 12; y < Y1 - 8; y += 24) posts.push([X0 - 1, y], [X1 - 2, y]);
  posts.push([X0 - 1, Y1 - 3], [X1 - 2, Y1 - 3]);
  for (const [x, y] of posts) box(ops, x, y, x < X0 ? DECK : -1, x + 3, y + 3, DECK + 3, POST[0], POST[1], POST[2]);
  // A bollard every second berth unit, each side.
  for (const l of G.lanes) if (l.pier === p) for (let u = 0; u < l.units; u += 2) { const x = l.side < 0 ? X0 + 2 : X1 - 6, y = l.y0 + u * U + 22; box(ops, x, y, DECK, x + 4, y + 4, DECK + 4, IRON[0], IRON[1], IRON[2]); }
}
function quayOps(ops, G) {
  const q = G.quay, z = QZ;
  // Flagstones in courses, a lighter kerb along the water's edge.
  const top = (x, y) => {
    if (y > q.y1 - 3) return KERB;
    const row = Math.floor((y - q.y0) / 8), xo = x - q.x0 + (row % 2) * 6, m = ((y - q.y0) % 8 + 8) % 8, n = ((xo % 12) + 12) % 12;
    if (m < 0.9 || n < 0.9) return MORTAR;
    return FLAGS[hash(row * 977 + Math.floor(xo / 12)) % FLAGS.length];
  };
  box(ops, q.x0, q.y0, -1, q.x1, q.y1, z, top, STONE[1], STONE[2]);
  // The sea wall: weed at the waterline, then coursed blocks.
  ops.push({ pts: [[q.x0, q.y1 + 0.02, -1], [q.x1, q.y1 + 0.02, -1], [q.x1, q.y1 + 0.02, 1.2], [q.x0, q.y1 + 0.02, 1.2]], c: ALGAE });
  ops.push({ pts: [[q.x1 + 0.02, q.y0, -1], [q.x1 + 0.02, q.y1, -1], [q.x1 + 0.02, q.y1, 1.2], [q.x1 + 0.02, q.y0, 1.2]], c: shade(ALGAE, 0.3) });
  ops.push({ pts: [[q.x0, q.y1 + 0.03, 3.4], [q.x1, q.y1 + 0.03, 3.4], [q.x1, q.y1 + 0.03, 4.1], [q.x0, q.y1 + 0.03, 4.1]], c: STONE_M });
  for (let x = q.x0 + 8; x < q.x1 - 2; x += 14) for (const [za, zb, o] of [[1.2, 3.4, 0], [4.1, z, 7]]) ops.push({ pts: [[x + o, q.y1 + 0.04, za], [x + o + 0.9, q.y1 + 0.04, za], [x + o + 0.9, q.y1 + 0.04, zb], [x + o, q.y1 + 0.04, zb]], c: STONE_M });
  // Iron bollards along the edge, between the piers.
  for (let x = q.x0 + 14; x < q.x1 - 8; x += 28) { if (G.piers.some(p => x > p.X0 - 8 && x < p.X1 + 4)) continue; box(ops, x, q.y1 - 7, z, x + 4, q.y1 - 3, z + 4, IRON[0], IRON[1], IRON[2]); }
}
function yardOps(ops, G) {
  const y = G.yard;
  const cob = (x, yy) => { const i = Math.floor((x - y.x0) / 5), j = Math.floor((yy - y.y0) / 4), m = ((yy - y.y0) % 4 + 4) % 4, n = ((x - y.x0 + (j % 2) * 2.5) % 5 + 5) % 5; return m < 0.8 || n < 0.8 ? hex(STONE_M) : COBBLE[hash(i * 53 + j) % 3]; };
  ops.push({ pts: rect(y.x0 + 2, y.y0 + 2, y.x1 + 4, y.y1 + 3, 0), c: SHADOW, a: 0.25 });
  box(ops, y.x0, y.y0, 0, y.x1, y.y1, 1, cob, STONE[2], STONE[2]);
  // A post-and-rail fence round the back and the far side; the quay side is open.
  for (let x = y.x0; x <= y.x1 - 2; x += 8) box(ops, x, y.y0, 1, x + 2, y.y0 + 2, 8, POST[0], POST[1], POST[2]);
  box(ops, y.x0, y.y0 + 0.5, 5.5, y.x1, y.y0 + 1.5, 6.6, WOOD[0], WOOD[0], WOOD[1]);
  for (let yy = y.y0 + 8; yy <= y.y1 - 2; yy += 8) box(ops, y.x1 - 2, yy, 1, y.x1, yy + 2, 8, POST[0], POST[1], POST[2]);
  box(ops, y.x1 - 1.5, y.y0, 5.5, y.x1 - 0.5, y.y1, 6.6, WOOD[0], WOOD[0], WOOD[1]);
}
function groundArt(G, hl) {
  const ops = [];
  if (!G.quay) { // tier 1: the lone jetty off the beach
    const p = G.piers[0];
    ops.push({ pts: rect(p.X0 + 2, p.Y0 + 3, p.X1 + 5, p.Y1 + 4, 0), c: SHADOW, a: 0.3 }); // its shadow on the water, cast east
    pierOps(ops, p, G);
    return rasterize(ops, hl ? HL : INK);
  }
  const q = G.quay;
  ops.push({ pts: rect(q.x0 + 3, q.y0 + 2, q.x1 + 6, q.y1 + 5, 0), c: SHADOW, a: 0.3 });
  for (const p of G.piers) ops.push({ pts: rect(p.X0 + 2, p.Y0 + 3, p.X1 + 5, p.Y1 + 4, 0), c: SHADOW, a: 0.3 });
  yardOps(ops, G);
  quayOps(ops, G);
  for (const p of G.piers) pierOps(ops, p, G); // after the quay: each pier steps down off its edge
  return rasterize(ops, hl ? HL : INK);
}

// ---------- the breakwater, the lighthouse and the beacon ----------
function segArt(sg, hl) {
  const ops = [], q = sg.quad, [nx, ny] = sg.n, seaward = nx + ny > 0; // does the sea side face the viewer?
  ops.push({ pts: q.map(([x, y]) => [x + 3, y + 2, 0]), c: SHADOW, a: 0.3 });
  // Rubble along the sea side: behind the wall first if that side faces away, in front if it faces us.
  const dx = (sg.b[0] - sg.a[0]) / sg.len, dy = (sg.b[1] - sg.a[1]) / sg.len, rubble = [];
  for (let s = 2; s < sg.len - 2; s += 6.5) {
    const h = hash(`${Math.round(sg.a[0] + dx * s)},${Math.round(sg.a[1] + dy * s)}`), r = 2.5 + (h % 4), off = 9 + (h >>> 3) % 3;
    const cx = sg.a[0] + dx * s + nx * off, cy = sg.a[1] + dy * s + ny * off, c = STONE[(h >>> 5) % 3];
    rubble.push(o => box(o, cx - r, cy - r, -1, cx + r, cy + r, 1.5 + (h >>> 7) % 4, c, shade(c, 0.25), shade(c, 0.4)));
  }
  if (!seaward) rubble.forEach(f => f(ops));
  // The wall's faces the viewer can see, back to front, then its paved top.
  const poly = (() => { let a = 0; for (let i = 0; i < 4; i++) { const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % 4]; a += x0 * y1 - x1 * y0; } return a > 0 ? q : [...q].reverse(); })();
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const a = poly[i], b = poly[(i + 1) % 4], fx = b[1] - a[1], fy = -(b[0] - a[0]);
    if (fx + fy <= 0) continue;
    const lit = fy >= fx, c = lit ? STONE[1] : STONE[2];
    faces.push({ k: a[0] + a[1] + b[0] + b[1], ops: [
      { pts: [[...a, -1], [...b, -1], [...b, BWZ], [...a, BWZ]], c },
      { pts: [[...a, -1], [...b, -1], [...b, 1.4], [...a, 1.4]], c: lit ? ALGAE : shade(ALGAE, 0.3) },
      { pts: [[...a, 4.4], [...b, 4.4], [...b, 5.1], [...a, 5.1]], c: STONE_M },
    ] });
  }
  for (const fc of faces.sort((p, r) => p.k - r.k)) ops.push(...fc.ops);
  const top = (x, y) => { const i = Math.floor(x / 9), j = Math.floor(y / 9), m = ((x % 9) + 9) % 9, n = ((y % 9) + 9) % 9; return m < 0.9 || n < 0.9 ? MORTAR : FLAGS[hash(i * 131 + j * 7) % FLAGS.length]; };
  ops.push({ pts: poly.map(([x, y]) => [x, y, BWZ]), c: top, z: BWZ });
  if (seaward) rubble.forEach(f => f(ops));
  return rasterize(ops, hl ? HL : INK);
}
function lighthouseArt(x, y, hl) {
  const ops = [], z = BWZ, RED = ['#c8423a', '#a3352f', '#842a26'], WHITE = ['#f3eee2', '#dcd4c4', '#c2b8a6'];
  ops.push({ pts: rect(x - 9, y - 9, x + 22, y + 16, 0), c: SHADOW, a: 0.3 });
  const plat = (px, py) => { const i = Math.floor(px / 6), j = Math.floor(py / 6), m = ((px % 6) + 6) % 6, n = ((py % 6) + 6) % 6; return m < 0.8 || n < 0.8 ? MORTAR : FLAGS[hash(i * 17 + j * 3) % 4]; };
  box(ops, x - 13, y - 13, -1, x + 13, y + 13, z, plat, STONE[1], STONE[2]);
  ops.push({ pts: [[x - 13, y + 13.02, -1], [x + 13, y + 13.02, -1], [x + 13, y + 13.02, 1.4], [x - 13, y + 13.02, 1.4]], c: ALGAE });
  ops.push({ pts: [[x + 13.02, y - 13, -1], [x + 13.02, y + 13, -1], [x + 13.02, y + 13, 1.4], [x + 13.02, y - 13, 1.4]], c: shade(ALGAE, 0.3) });
  box(ops, x - 8, y - 8, z, x + 8, y + 8, z + 4, STONE[0], STONE[1], STONE[2]); // plinth
  for (let i = 0; i < 6; i++) { const c = i % 2 ? RED : WHITE, w = 6.5 - i * 0.45; box(ops, x - w, y - w, z + 4 + i * 6, x + w, y + w, z + 10 + i * 6, c[0], c[1], c[2]); }
  ops.push({ pts: [[x - 2, y + 6.55, z + 4], [x + 2, y + 6.55, z + 4], [x + 2, y + 6.55, z + 10], [x - 2, y + 6.55, z + 10]], c: '#4a3020' }); // the keeper's door
  ops.push({ pts: [[x - 1, y + 5.2, z + 22], [x + 1, y + 5.2, z + 22], [x + 1, y + 5.2, z + 25], [x - 1, y + 5.2, z + 25]], c: GLASS }); // a slit window
  const zg = z + 40;
  box(ops, x - 8, y - 8, zg, x + 8, y + 8, zg + 2, IRON[0], IRON[1], IRON[2]); // the gallery
  for (const [a, b] of [[-8, 8], [8, 8], [8, -8]]) box(ops, x + a - (a > 0 ? 1 : 0), y + b - (b > 0 ? 1 : 0), zg + 2, x + a + (a > 0 ? 0 : 1), y + b + (b > 0 ? 0 : 1), zg + 5, IRON[1], IRON[1], IRON[2]);
  box(ops, x - 8, y + 7.2, zg + 4.4, x + 8, y + 8, zg + 5, IRON[1], IRON[1], IRON[2]);
  box(ops, x + 7.2, y - 8, zg + 4.4, x + 8, y + 8, zg + 5, IRON[1], IRON[1], IRON[2]);
  box(ops, x - 4.5, y - 4.5, zg + 2, x + 4.5, y + 4.5, zg + 10, '#2c3550', '#5a74a8', '#3d5687'); // the lantern room
  for (const o of [-1.5, 1.5]) { ops.push({ pts: [[x + o - 0.4, y + 4.55, zg + 2], [x + o + 0.4, y + 4.55, zg + 2], [x + o + 0.4, y + 4.55, zg + 10], [x + o - 0.4, y + 4.55, zg + 10]], c: IRON[2] }); ops.push({ pts: [[x + 4.55, y + o - 0.4, zg + 2], [x + 4.55, y + o + 0.4, zg + 2], [x + 4.55, y + o + 0.4, zg + 10], [x + 4.55, y + o - 0.4, zg + 10]], c: IRON[2] }); }
  pyramid(ops, x - 6, y - 6, x + 6, y + 6, zg + 10, zg + 17, RED[0], RED[2]);
  box(ops, x - 0.6, y - 0.6, zg + 16, x + 0.6, y + 0.6, zg + 20, IRON[0], IRON[1], IRON[2]);
  return rasterize(ops, hl ? HL : INK);
}
function beaconArt(x, y, hl) {
  const ops = [], z = BWZ, G2 = ['#3a9a55', '#2e7a44', '#235e35'], W2 = ['#f3eee2', '#dcd4c4', '#c2b8a6'];
  ops.push({ pts: rect(x - 7, y - 7, x + 14, y + 12, 0), c: SHADOW, a: 0.3 });
  box(ops, x - 10, y - 8, -1, x + 10, y + 10, z, STONE[0], STONE[1], STONE[2]);
  ops.push({ pts: [[x - 10, y + 10.02, -1], [x + 10, y + 10.02, -1], [x + 10, y + 10.02, 1.4], [x - 10, y + 10.02, 1.4]], c: ALGAE });
  for (let i = 0; i < 3; i++) { const c = i % 2 ? W2 : G2; box(ops, x - 3.5, y - 3.5, z + i * 4, x + 3.5, y + 3.5, z + 4 + i * 4, c[0], c[1], c[2]); }
  box(ops, x - 2.5, y - 2.5, z + 12, x + 2.5, y + 2.5, z + 16, '#2c3550', '#5a74a8', '#3d5687');
  pyramid(ops, x - 3.5, y - 3.5, x + 3.5, y + 3.5, z + 16, z + 20, G2[0], G2[2]);
  return rasterize(ops, hl ? HL : INK);
}

// ---------- sheds and cranes ----------
// The tier-1 warehouse (level 3+): a plank shed with a red gabled roof, west of the jetty's foot.
function shedRect(D) { return [(D.cx - 4) * T + 2, (D.foot - 1) * T + 3, (D.cx - 1) * T - 3, (D.foot + 1) * T - 5]; }
function shedArt([x0, y0, x1, y1], z0, roof, hl) {
  const ym = (y0 + y1) / 2, H = 16 + z0, R = 25 + z0, ops = [], [r0, r1] = ROOFS[roof] || ROOF;
  ops.push({ pts: rect(x0 + 3, y0 - 2, x1 + 8, y1 + 2, z0), c: SHADOW, a: 0.3 });
  ops.push({ pts: [[x1, y0, z0], [x1, y1, z0], [x1, y1, H], [x1, ym, R], [x1, y0, H]], c: WOOD[1] }); // east gable
  ops.push({ pts: [[x0, y1, z0], [x1, y1, z0], [x1, y1, H], [x0, y1, H]], c: WOOD[0] }); // south wall
  for (let z = z0 + 4; z < H; z += 4) ops.push({ pts: [[x0, y1 + 0.02, z], [x1, y1 + 0.02, z], [x1, y1 + 0.02, z + 0.9], [x0, y1 + 0.02, z + 0.9]], c: WOOD[1] }); // clapboards
  const dx = (x0 + x1) / 2;
  ops.push({ pts: [[dx - 8, y1 + 0.05, z0], [dx + 8, y1 + 0.05, z0], [dx + 8, y1 + 0.05, z0 + 12], [dx - 8, y1 + 0.05, z0 + 12]], c: '#4a3020' }); // the big door
  ops.push({ pts: [[dx - 0.6, y1 + 0.08, z0], [dx + 0.6, y1 + 0.08, z0], [dx + 0.6, y1 + 0.08, z0 + 12], [dx - 0.6, y1 + 0.08, z0 + 12]], c: '#2e1d14' });
  if (x1 - x0 > 44) for (const wx of [x0 + 6, x1 - 12]) ops.push({ pts: [[wx, y1 + 0.05, z0 + 6], [wx + 6, y1 + 0.05, z0 + 6], [wx + 6, y1 + 0.05, z0 + 11], [wx, y1 + 0.05, z0 + 11]], c: GLASS });
  ops.push({ pts: [[x0 - 2, y0 - 2, H - 1], [x1 + 2, y0 - 2, H - 1], [x1 + 2, ym, R + 0.5], [x0 - 2, ym, R + 0.5]], c: r1 });
  ops.push({ pts: [[x0 - 2, ym, R + 0.5], [x1 + 2, ym, R + 0.5], [x1 + 2, y1 + 2, H - 1], [x0 - 2, y1 + 2, H - 1]], c: r0 });
  for (let k = 1; k < 4; k++) { const y = ym + (y1 + 2 - ym) * k / 4, z = R + 0.5 - (R + 1.5 - H) * k / 4; ops.push({ pts: [[x0 - 2, y, z], [x1 + 2, y, z], [x1 + 2, y + 0.9, z - 0.5], [x0 - 2, y + 0.9, z - 0.5]], c: shade(r0, 0.25) }); } // shingle courses
  return rasterize(ops, hl ? HL : INK);
}
// The tier-1 crane (level 4+): a stone footing on the east bank, a post and a jib out over the water.
const craneAt = D => [(D.cx + 3) * T + 4, D.foot * T + 2];
function craneArt(D, hl) {
  const [bx, by] = craneAt(D), tipY = D.sea * T + 2, ops = [];
  ops.push({ pts: rect(bx + 2, by + 2, bx + 16, by + 14, 0), c: SHADOW, a: 0.3 });
  box(ops, bx, by, 0, bx + 12, by + 12, 5, STONE[0], STONE[1], STONE[2]);
  box(ops, bx + 3, by - 6, 36, bx + 9, by + 3, 43, IRON[0], IRON[1], IRON[2]); // counterweight
  box(ops, bx + 4, by + 4, 5, bx + 8, by + 8, 42, MAST[0], MAST[1], MAST[2]);
  ops.push({ pts: [[bx + 8, by + 8, 26], [bx + 8, by + 22, 38], [bx + 8, by + 22, 39.5], [bx + 8, by + 8, 27.8]], c: MAST[2] }); // a brace
  box(ops, bx + 5, by + 3, 38, bx + 7, tipY, 41, MAST[0], MAST[1], MAST[2]);
  return rasterize(ops, hl ? HL : INK);
}
// A pier crane (tier 2+): the footing and post in the middle of the pier near the quay, and (a separate
// part, so it sorts over a ship under it) the jib out east over the first berth.
const JZ = 46;
function pierCraneArt(c, hl) {
  const { bx, by, z0 } = c, ops = [];
  ops.push({ pts: rect(bx + 2, by + 2, bx + 15, by + 14, z0), c: SHADOW, a: 0.3 });
  box(ops, bx, by, z0, bx + 12, by + 12, z0 + 4, STONE[0], STONE[1], STONE[2]);
  box(ops, bx - 5, by + 3, z0 + JZ - 4, bx + 3, by + 9, z0 + JZ + 3, IRON[0], IRON[1], IRON[2]); // counterweight
  box(ops, bx + 4, by + 4, z0 + 4, bx + 8, by + 8, z0 + JZ + 1, MAST[0], MAST[1], MAST[2]);
  ops.push({ pts: [[bx + 8, by + 8, z0 + 28], [bx + 20, by + 8, z0 + JZ - 2], [bx + 20, by + 8, z0 + JZ - 0.5], [bx + 8, by + 8, z0 + 29.8]], c: MAST[2] }); // a brace
  return rasterize(ops, hl ? HL : INK);
}
function jibArt(c, hl) {
  const { bx, by, z0, tipX } = c, ops = [];
  box(ops, bx + 3, by + 5, z0 + JZ - 1, tipX + 1, by + 7, z0 + JZ + 2, MAST[0], MAST[1], MAST[2]);
  return rasterize(ops, hl ? HL : INK);
}
function buoyArt(col) {
  const ops = [], c = BUOY[col];
  ops.push({ pts: rect(-1, -1, 6, 5, 0), c: SHADOW, a: 0.3 });
  box(ops, -3, -3, -1, 3, 3, 3, c[0], c[1], c[2]);
  box(ops, -3, -3, 3, 3, 3, 4.5, '#f3eee2', '#dcd4c4', '#c2b8a6');
  pyramid(ops, -3, -3, 3, 3, 4.5, 11, c[1], c[2]);
  box(ops, -0.7, -0.7, 10.5, 0.7, 0.7, 13, IRON[0], IRON[1], IRON[2]);
  return rasterize(ops, INK);
}

// ---------- boats ----------
// Models are built in the boat's own frame (x across, y from the stern at 0 to the bow at L, z up) and
// turned to a heading: S (out to sea, how every moored boat lies), E, W or N. Parts are listed stern to
// bow, which is back to front for S and E; only symmetrical boats (the rowboat and the tug, whose
// wheelhouse holds its funnel) ever head W or N.
const HEAD = { S: (x, y) => [x, y], E: (x, y) => [y, -x], W: (x, y) => [-y, x], N: (x, y) => [-x, -y] };
const HEADINV = { S: (X, Y) => [X, Y], E: (X, Y) => [-Y, X], W: (X, Y) => [Y, -X], N: (X, Y) => [-X, -Y] };
function modeler(h) {
  const M = HEAD[h], back = HEADINV[h], ops = [];
  const P = ([x, y, z]) => { const [X, Y] = M(x, y); return [X, Y, z]; };
  return {
    ops,
    poly(pts, c) { ops.push({ pts: pts.map(P), c }); },
    flat(pts, z, c) { ops.push({ pts: pts.map(([x, y]) => P([x, y, z])), c: typeof c === 'function' ? (X, Y) => c(...back(X, Y)) : c, z }); },
    box(x0, y0, z0, x1, y1, z1, top, south, east) {
      const a = M(x0, y0), b = M(x1, y1);
      box(ops, Math.min(a[0], b[0]), Math.min(a[1], b[1]), z0, Math.max(a[0], b[0]), Math.max(a[1], b[1]), z1, top, south, east);
    },
    /** The hull: deck outline at Z down to a narrower waterline; `bands` [[depth 0–1, colour], …] from the rail down. */
    hull(L, half, Z, taper, bands) {
      const deck = [[-half, 1], [half, 1], [half, taper], [0, L], [-half, taper]];
      const wl = [[-half + 2, 3], [half - 2, 3], [half - 2, taper], [0, L - 3], [-half + 2, taper]];
      const Dk = deck.map(p => M(...p)), Wl = wl.map(p => M(...p));
      ops.push({ pts: Wl.map(([x, y]) => [x + 3, y + 2, 0]), c: SHADOW, a: 0.3 });
      const lv = [0, ...bands.map(b => b[0])], rings = lv.map(f => Dk.map((p, i) => [p[0] + (Wl[i][0] - p[0]) * f, p[1] + (Wl[i][1] - p[1]) * f]));
      const faces = [];
      for (let i = 0; i < 5; i++) {
        const j = (i + 1) % 5, a = Dk[i], b = Dk[j], nx = b[1] - a[1], ny = -(b[0] - a[0]);
        if (nx + ny <= 0) continue;
        const lit = ny >= nx;
        faces.push({ k: a[0] + a[1] + b[0] + b[1], ops: bands.map(([, c], k) => {
          const r0 = rings[k], r1 = rings[k + 1], z0 = Z * (1 - lv[k]), z1 = Z * (1 - lv[k + 1]);
          return { pts: [[...r0[i], z0], [...r0[j], z0], [...r1[j], z1], [...r1[i], z1]], c: lit ? c : shade(c, 0.3) };
        }) });
      }
      for (const fc of faces.sort((p, q) => p.k - q.k)) ops.push(...fc.ops);
      return deck;
    },
  };
}
const sailPlane = (m, y, x0, x1, za, zb, c) => m.poly([[x0, y, za], [x1, y, za], [x1, y, zb], [x0, y, zb]], c);
function sloop(m, accent) {
  const L = 46, half = 9, Z = 8, taper = 31, pitch = 4.5, seam = 1.3;
  const deck = m.hull(L, half, Z, taper, [[0.4, accent], [1, HULL[0]]]);
  const edge = y => (y < taper ? half : half * (L - y) / (L - taper));
  m.flat(deck, Z, (x, y) => (Math.abs(x) > edge(y) - 1.4 || y < 2.4 ? RAIL : ((x + 20) % pitch) < seam ? DSEAM : SHIPDECK[Math.floor((x + 20) / pitch) % 2]));
  m.box(-6, 3, Z, 6, 12, Z + 9, ROOF[0], CABIN[0], CABIN[1]); // the deckhouse aft
  m.poly([[-2, 12.05, Z + 2], [2, 12.05, Z + 2], [2, 12.05, Z + 6], [-2, 12.05, Z + 6]], GLASS);
  m.box(-1, 21, Z, 1, 23, Z + 38, MAST[0], MAST[1], MAST[2]);
  m.box(-12, 21.6, Z + 33, 12, 22.4, Z + 34.5, MAST[0], MAST[1], MAST[2]); // the yard
  // A square sail facing the bow, striped in the accent.
  sailPlane(m, 23.6, -11, 11, Z + 11, Z + 12, SAIL_SH); sailPlane(m, 23.6, -11, 11, Z + 12, Z + 19, SAIL); sailPlane(m, 23.6, -11, 11, Z + 19, Z + 24, accent); sailPlane(m, 23.6, -11, 11, Z + 24, Z + 32.5, SAIL);
  m.box(-0.8, L - 2, Z + 0.5, 0.8, L + 7, Z + 2, MAST[0], MAST[1], MAST[2]); // bowsprit
}
function dinghy(m, accent) {
  const L = 26, half = 6, Z = 5, taper = 17;
  const deck = m.hull(L, half, Z, taper, [[0.45, accent], [1, HULL[0]]]);
  const edge = y => (y < taper ? half : half * (L - y) / (L - taper));
  m.flat(deck, Z, (x, y) => (Math.abs(x) > edge(y) - 1.3 || y < 2.2 ? RAIL : (y > 5.5 && y < 7.2) || (y > 12.5 && y < 14.2) ? THWART : FLOOR));
  m.box(-0.7, 9, Z, 0.7, 10.4, Z + 22, MAST[0], MAST[1], MAST[2]);
  m.box(-0.5, 10.4, Z + 2.4, 0.5, 21, Z + 3.4, MAST[0], MAST[1], MAST[2]); // the boom
  // A leg-of-mutton sail along the boat (it faces the viewer from the east), an accent band at its foot.
  m.poly([[0.8, 10.5, Z + 3.4], [0.8, 10.5, Z + 22], [0.8, 21, Z + 3.4]], SAIL);
  m.poly([[0.85, 10.5, Z + 3.4], [0.85, 10.5, Z + 6.5], [0.85, 19.2, Z + 3.4]], accent);
}
function brig(m, accent) {
  const L = 72, half = 12, Z = 10, taper = 50, pitch = 4.5, seam = 1.3;
  const deck = m.hull(L, half, Z, taper, [[0.26, accent], [0.42, '#efe4c8'], [1, HULL[1]]]);
  const edge = y => (y < taper ? half : half * (L - y) / (L - taper));
  m.flat(deck, Z, (x, y) => {
    if (Math.abs(x) > edge(y) - 1.6 || y < 2.6) return RAIL;
    if (y > 15.5 && y < 29 && Math.abs(x) < 8.5) return Math.abs(x) > 7.5 || y < 16.5 || y > 28 ? HATCH_L : ((y - 15.5) % 4.5) < 0.9 ? HATCH_L : HATCH; // the cargo hatch
    return ((x + 24) % pitch) < seam ? DSEAM : SHIPDECK[Math.floor((x + 24) / pitch) % 2];
  });
  m.box(-9, 3, Z, 9, 13, Z + 9, ROOF[1], CABIN[0], CABIN[1]); // the deckhouse aft
  for (const x of [-6, 2.5]) m.poly([[x, 13.05, Z + 3], [x + 3.5, 13.05, Z + 3], [x + 3.5, 13.05, Z + 6.5], [x, 13.05, Z + 6.5]], GLASS);
  m.box(-4, 5, Z + 9, 4, 10, Z + 13, ROOF[0], CABIN[0], CABIN[1]); // the wheelhouse on top
  // Mainmast: course and topsail, the course striped in the accent.
  m.box(-1.3, 30, Z, 1.3, 32.6, Z + 52, MAST[0], MAST[1], MAST[2]);
  m.box(-15, 30.8, Z + 45, 15, 31.8, Z + 46.5, MAST[0], MAST[1], MAST[2]);
  m.box(-12, 30.8, Z + 33.5, 12, 31.8, Z + 35, MAST[0], MAST[1], MAST[2]);
  sailPlane(m, 33.7, -13.5, 13.5, Z + 13, Z + 14, SAIL_SH); sailPlane(m, 33.7, -13.5, 13.5, Z + 14, Z + 21, SAIL); sailPlane(m, 33.7, -13.5, 13.5, Z + 21, Z + 25, accent); sailPlane(m, 33.7, -13.5, 13.5, Z + 25, Z + 32.5, SAIL);
  sailPlane(m, 33.7, -10.5, 10.5, Z + 36, Z + 44.5, SAIL);
  // Foremast.
  m.box(-1.2, 52, Z, 1.2, 54.4, Z + 44, MAST[0], MAST[1], MAST[2]);
  m.box(-12, 52.6, Z + 38.5, 12, 53.6, Z + 40, MAST[0], MAST[1], MAST[2]);
  sailPlane(m, 55.5, -11, 11, Z + 12, Z + 13, SAIL_SH); sailPlane(m, 55.5, -11, 11, Z + 13, Z + 20, SAIL); sailPlane(m, 55.5, -11, 11, Z + 20, Z + 24, accent); sailPlane(m, 55.5, -11, 11, Z + 24, Z + 37.5, SAIL);
  m.box(-1, L - 2, Z + 1, 1, L + 11, Z + 3, MAST[0], MAST[1], MAST[2]); // bowsprit
}
function shipArt(cls, accent, head, hl) {
  const m = modeler(head);
  (cls === 'dinghy' ? dinghy : cls === 'cargo' ? brig : sloop)(m, accent);
  return rasterize(m.ops, hl ? HL : INK);
}
// The tug (tier 3+): a red hull, a white wheelhouse with its funnel on top (so it reads from any heading).
const TUG = { L: 24, half: 7 };
function tugArt(head, hl) {
  const m = modeler(head), L = 24, half = 7, Z = 5, taper = 15;
  const deck = m.hull(L, half, Z, taper, [[0.45, '#c23b2e'], [1, '#2e2a33']]);
  const edge = y => (y < taper ? half : half * (L - y) / (L - taper));
  m.flat(deck, Z, (x, y) => (Math.abs(x) > edge(y) - 1.3 || y < 2.2 ? hex('#8e2a25') : hex('#5d5964')));
  m.box(-4.5, 5, Z, 4.5, 14, Z + 8, '#3d3a44', '#ece6d6', '#cdc5b2');
  m.poly([[-3, 14.05, Z + 4], [3, 14.05, Z + 4], [3, 14.05, Z + 6.5], [-3, 14.05, Z + 6.5]], GLASS);
  m.box(-1.8, 8, Z + 8, 1.8, 11.6, Z + 11, '#2a2730', '#2a2730', '#1e1c24');
  m.box(-1.8, 8, Z + 11, 1.8, 11.6, Z + 12.5, '#f2b134', '#f2b134', '#c98e22');
  m.box(-1.8, 8, Z + 12.5, 1.8, 11.6, Z + 14, '#2a2730', '#2a2730', '#1e1c24');
  m.box(-2, L - 3.5, 0.5, 2, L - 0.5, Z, '#1d1a20', '#1d1a20', '#141216'); // the bow fender
  return rasterize(m.ops, hl ? HL : INK);
}
// The rowboat: tied up at the main pier head, and (tier 4) rowing about the basin; `fr` is the oar stroke.
const ROW = { L: 23, half: 6 };
function rowboatArt(head, fr, hl) {
  const m = modeler(head), L = 23, half = 6, Z = 4, taper = 15;
  const deck = m.hull(L, half, Z, taper, [[0.4, WOOD[0]], [1, HULL[0]]]);
  const edge = y => (y < taper ? half : half * (L - y) / (L - taper));
  m.flat(deck, Z, (x, y) => (Math.abs(x) > edge(y) - 1.4 || y < 2.4 ? RAIL : (y > 7 && y < 8.8) || (y > 12.5 && y < 14.2) ? THWART : FLOOR));
  if (fr != null) for (const s of [-1, 1]) {
    const a = [s * 5, 10.5], b = [s * 14, 10.5 + (fr ? -4.5 : 4.5)], len = Math.hypot(b[0] - a[0], b[1] - a[1]), px = -(b[1] - a[1]) / len * 0.7, py = (b[0] - a[0]) / len * 0.7;
    m.flat([[a[0] + px, a[1] + py], [b[0] + px, b[1] + py], [b[0] - px, b[1] - py], [a[0] - px, a[1] - py]], Z + 0.8, '#c49a66');
  }
  return rasterize(m.ops, hl ? HL : INK);
}

// An 8×8 crate (the pack's ui/Crate.png is 16 px: too big for a deck this size), a pennant per colour, gulls.
function glyph(map, pal) {
  const c = document.createElement('canvas'); c.width = map[0].length; c.height = map.length;
  const g = c.getContext('2d');
  map.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return c;
}
let CRATE = null, GULLS = null;
const crate = () => (CRATE ||= glyph(['.oooooo.', 'oLLLLLLo', 'oDmmmmDo', 'omDmmDmo', 'ommDDmmo', 'omDmmDmo', 'oDmmmmDo', 'oooooooo'],
  { o: '#2a1a14', L: '#e0b070', m: '#b07a42', D: '#7a4f2e' }));
const gulls = () => (GULLS ||= [
  glyph(['o.....o', 'wo...ow', '.wwoww.', '...o...'], { o: '#1d1233', w: '#f4f1ea' }),
  glyph(['.......', 'ooo.ooo', 'wwwowww', '...o...'], { o: '#1d1233', w: '#f4f1ea' }),
]);
const pennants = new Map();
const pennant = (color, fr) => {
  const k = `${color}|${fr}`;
  if (!pennants.has(k)) pennants.set(k, glyph(fr ? ['ooooo..', 'occcooo', 'occccco', 'ooooooo'] : ['oooooo.', 'occccoo', 'occco..', 'ooo....'], { o: '#1d1233', c: color }));
  return pennants.get(k);
};
const headOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy < 0 ? 'N' : 'S');
const rnd = s => (hash(s) % 10000) / 10000;

// ---------- the engine's harbour props (engine/art/props/_harbour-kit.js) ----------
// The classic builders, re-exported for the engine's 32x16 tile. `s` is the projection scale (default 1 = the
// classic ISO 0.8; the engine passes 1.25 so ISO * s = 1). Each returns { ox, oy, w, h, data } (img only in a browser).
const scaled = (s, f) => { const o = PS; PS = s || 1; try { return f(); } finally { PS = o; } };
export const harbourArt = {
  ship: (cls, accent, head, hl, s) => scaled(s, () => shipArt(cls, accent, head, hl)),
  tug: (head, hl, s) => scaled(s, () => tugArt(head, hl)),
  rowboat: (head, fr, hl, s) => scaled(s, () => rowboatArt(head, fr, hl)),
  lighthouse: (x, y, hl, s) => scaled(s, () => lighthouseArt(x, y, hl)),
  beacon: (x, y, hl, s) => scaled(s, () => beaconArt(x, y, hl)),
  shed: (r, z0, roof, hl, s) => scaled(s, () => shedArt(r, z0, roof, hl)),
  pierCrane: (c, hl, s) => scaled(s, () => pierCraneArt(c, hl)),
  jib: (c, hl, s) => scaled(s, () => jibArt(c, hl)),
  buoy: (col, s) => scaled(s, () => buoyArt(col)),
  breakwater: (sg, hl, s) => scaled(s, () => segArt(sg, hl)),
  quay: (q, hl, s) => scaled(s, () => { const ops = []; ops.push({ pts: rect(q.x0 + 3, q.y0 + 2, q.x1 + 6, q.y1 + 5, 0), c: SHADOW, a: 0.3 }); quayOps(ops, { quay: q, piers: [] }); return rasterize(ops, hl ? HL : INK); }),
};
export const HARBOUR_SHIPS = SHIPS;
