// The separate layout (WorldInput.layout 'apart'): every settlement gets its own area, with open ground of at least
// `gap` tiles between two areas, instead of packing every block round the shared square. Pure, no DOM, no clock.
// The engine only places the areas; the world's layout hook decides what an area looks like (LayoutInput.apart).
//
// Placement with a plot (apart.plot, placePlots): every settlement stands on a fixed area, and its centre comes from
// names only, never from the store, so every host draws the same archipelago for the same names:
//   - A fixed set of SLOTS slots (plotSlots): blue-noise points, nearest the origin first, each plot `gap` to
//     gap + spread tiles of open ground from its nearest neighbour. The same on every host (integer maths only).
//   - A name's home is one of the first HOME slots, from a hash of the name; it then tries the other slots by their
//     distance from its home (slotOrder).
//   - The names are `places` (every project the input names: in the app, every island file, with or without a session
//     today), then any name on show that is not a place. Each group takes its slots in name order, so a place keeps
//     its slot whoever comes and goes. A name with no place can lose its slot to an earlier one.
//   - Nothing about the placement is kept: a saved `apart` record (from 0.1.7 and before) is dropped.
// Placement without a plot (placeApart's own path):
//   - An area is the block grown by `reach` tiles on each side. reach grows with the settlement's homes and each side is
//     clamped to `side` (never below the block plus reach[0] on each side), so a settlement's area scales with its homes.
//   - A settlement keeps its area centre once it has one (persisted.blocks[name].apart). A block that grows or shrinks
//     stays centred there; it moves when it grows to within the gap of another. When the world's gap grew since they
//     were placed, the standing areas spread out once from their middle (the arrangement stays).
//   - A newcomer looks along RAYS rays from the middle of the areas already taken, at angles and with an extra gap (0..spread tiles) drawn from its
//     name, and takes the first free centre on each ray (centres snap to `step` tiles); of those it takes the nearest,
//     after a small jitter drawn from its name. So a cluster grows outward with uneven gaps and offsets (no lattice look),
//     and placement does not depend on the input order. Newcomers are placed in name order.
//   - An arrival never moves a settlement that already has a centre: it only takes free ground, and a settlement
//     that leaves keeps its area for mod.rules.layout.reserveMs (like a hidden block in the shared layout).
import { hash } from '../core/rng.js';
import { near } from '../mod/kit/layout.js';
import { FIT_VERSION, compactOn } from './fit.js';

/** Defaults for mod.rules.layout.apart (every field optional). reach: [min, max] tiles round the block; per: homes
 *  per extra tile of reach; side: [min, max] area side in tiles; gap: least tiles between two areas; step: centres snap
 *  to this many tiles; spread: the most extra gap (tiles) a newcomer keeps, drawn from its name per ray.
 *  plot: [w, h], a fixed area for every settlement (its plot), whatever its size: the town grows inside it and the area
 *  never changes, so neither the positions nor the gaps do. fringe: tiles of plot kept round the core, the rect a town
 *  must fit in (rules-phase.js clamps a plan that would not). Without a plot the area follows the homes (reach, side). */
export const APART = Object.freeze({ reach: Object.freeze([5, 8]), per: 3, side: Object.freeze([26, 60]), gap: 3, step: 2, spread: 1, plot: null, fringe: 8 });
/** Rays a newcomer looks along (freeCentre); GROW: tiles of distance one tile of a wider cluster box costs. */
export const RAYS = 24, GROW = 0.5;

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
/** The resolved apart constants of a mod (APART for each missing field). Throws on a malformed field. */
export function apartOf(mod) {
  const a = mod?.rules?.layout?.apart;
  if (a == null) return APART;
  const pair = (v, max) => Array.isArray(v) && v.length === 2 && int(v[0], 1, max) && int(v[1], v[0], max);
  const out = { ...APART, ...a };
  const plot = out.plot == null || (Array.isArray(out.plot) && out.plot.length === 2 && int(out.plot[0], 8, 512) && int(out.plot[1], 8, 512));
  if (!pair(out.reach, 64) || !pair(out.side, 512) || !int(out.per, 1, 64) || !int(out.gap, 0, 64) || !int(out.step, 1, 16) || !int(out.spread, 0, 32)
    || !plot || !int(out.fringe, 0, 64) || (out.plot && 2 * out.fringe + 4 > Math.min(...out.plot)))
    throw new Error(`engine: mod ${mod?.id ?? '?'} rules.layout.apart must be { reach?: [min, max], per?, side?: [min, max], gap?, step?, spread?, plot?: [w, h], fringe? } (integers; a plot wider than twice the fringe)`);
  return out;
}

/** The core of a plot: the rect inside the fringe that a town (its block and ring road) must fit in, or null (no plot). */
export function coreOf(area, A) {
  return A.plot ? { x: area.x + A.fringe, y: area.y + A.fringe, w: area.w - 2 * A.fringe, h: area.h - 2 * A.fringe } : null;
}
/** The largest block (w, h) a plot's core holds with its ring road round it, or null (no plot). */
export const plotBlockMax = A => (A.plot ? { w: A.plot[0] - 2 * A.fringe - 2, h: A.plot[1] - 2 * A.fringe - 2 } : null);

/** The area size for a w x h block with `homes` homes: { w, h, reach }. */
export function areaSize(w, h, homes, A = APART) {
  const [r0, r1] = A.reach, [s0, s1] = A.side;
  const reach = Math.min(r1, r0 + Math.floor(Math.max(0, homes | 0) / A.per));
  const side = (b, r) => Math.max(b + 2 * r0, Math.min(s1, Math.max(s0, b + 2 * r)));
  return { w: side(w, reach), h: side(h, reach), reach };
}

/** The area rect of a w x h block centred on (cx, cy), and the block rect inside it. */
export function areaAt(cx, cy, w, h, size) {
  const block = { x: cx - (w >> 1), y: cy - (h >> 1), w, h };
  // a plot (size.fixed) is centred on (cx, cy) itself, so its rect does not depend on the block
  if (size.fixed) return { block, area: { x: cx - (size.w >> 1), y: cy - (size.h >> 1), w: size.w, h: size.h } };
  return { block, area: { x: block.x - ((size.w - w) >> 1), y: block.y - ((size.h - h) >> 1), w: size.w, h: size.h } };
}

/** A newcomer's centre: the first free centre on each of RAYS rays from the middle of the taken areas, where a w x h block with this area
 *  size keeps gap + extra tiles from every rect in `taken`; the nearest of them wins (distance, plus GROW per tile it
 *  widens the cluster's box, plus a jitter of up to 3 tiles). The ray angles, each ray's extra gap (0..spread) and the jitter are drawn from `name`, so two names pick
 *  different spots round the same cluster and the gaps differ. The first centre (nothing taken) is the origin. */
export function freeCentre(name, w, h, size, taken, A = APART) {
  if (!taken.length) return [0, 0];
  const S = A.step, spread = A.spread ?? 0, turn = (hash(`apart:${name}`) % 10000) / 10000;
  const fits = (cx, cy, g) => { const { area } = areaAt(cx, cy, w, h, size); return !taken.some(o => near(area, o, g)); };
  // the rays start at the middle of the taken areas (the mean of their centres), so the cluster grows round, not in a line
  let mx = 0, my = 0, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const o of taken) {
    mx += o.x + o.w / 2; my += o.y + o.h / 2;
    bx0 = Math.min(bx0, o.x); by0 = Math.min(by0, o.y); bx1 = Math.max(bx1, o.x + o.w); by1 = Math.max(by1, o.y + o.h);
  }
  mx /= taken.length; my /= taken.length;
  // how much a centre widens the cluster's bounding box (w + h): a spot that fills in beats one that sticks out
  const grows = (cx, cy) => {
    const { area: r } = areaAt(cx, cy, w, h, size);
    return Math.max(bx1, r.x + r.w) - Math.min(bx0, r.x) + Math.max(by1, r.y + r.h) - Math.min(by0, r.y) - (bx1 - bx0) - (by1 - by0);
  };
  // how far a ray may go: past every taken rect (a free centre is always found before that)
  let far = 0;
  for (const o of taken) far = Math.max(far, Math.abs(o.x - mx), Math.abs(o.y - my), Math.abs(o.x + o.w - mx), Math.abs(o.y + o.h - my));
  far += Math.max(size.w, size.h) * 2 + A.gap + spread + 2 * S;
  const snap = v => (Math.round(v / S) * S) || 0;   // no -0
  let best = null;
  for (let j = 0; j < RAYS; j++) {
    const h0 = hash(`apart:${name}:${j}`), a = 2 * Math.PI * (j + turn + ((h0 % 1000) / 1000 - 0.5) * 0.8) / RAYS;
    const g = A.gap + (spread ? (h0 >>> 10) % (spread + 1) : 0), dx = Math.cos(a), dy = Math.sin(a);
    let px = NaN, py = NaN;
    for (let t = 0; t <= far; t += S / 2) {
      const cx = snap(mx + dx * t), cy = snap(my + dy * t);
      if (cx === px && cy === py) continue;
      px = cx; py = cy;
      if (!fits(cx, cy, g)) continue;
      const d = Math.hypot(cx - mx, cy - my) + GROW * grows(cx, cy) + ((h0 >>> 20) % 1000) / 1000 * 3;
      if (!best || d < best.d) best = { cx, cy, d };
      break;
    }
  }
  if (!best) throw new Error(`placeApart: no room for a ${w}x${h} block`);
  return [best.cx, best.cy];
}

/** Spread standing areas out from their middle by one factor, so every pair keeps `gap` tiles and the arrangement
 *  (who sits next to whom, in which direction) stays. items: [{ cx, cy, area }]; returns [[cx, cy], ...] in their order,
 *  snapped to `step`. The factor grows in 1/20 steps from 1: the least that clears every pair. */
export function spreadOut(items, gap, step = 1) {
  if (items.length < 2) return items.map(i => [i.cx, i.cy]);
  const mx = items.reduce((t, i) => t + i.cx, 0) / items.length, my = items.reduce((t, i) => t + i.cy, 0) / items.length;
  const snap = v => (Math.round(v / step) * step) || 0;
  for (let f = 1; f <= 64; f += 0.05) {
    const c = items.map(i => [snap(mx + (i.cx - mx) * f), snap(my + (i.cy - my) * f)]);
    const r = items.map((i, n) => ({ x: i.area.x + c[n][0] - i.cx, y: i.area.y + c[n][1] - i.cy, w: i.area.w, h: i.area.h }));
    if (r.every((a, n) => r.every((b, m) => m <= n || !near(a, b, gap)))) return c;
  }
  throw new Error('placeApart: no spread clears the gap');
}

/**
 * placeBlocks for the separate layout (sites.js calls it when the input asks for it). Same bookkeeping as the shared
 * placement (persisted.blocks: rect, accent, tier, cap, crowns, seen, fit, nest; repack is not used here) plus
 * `apart: { cx, cy, x, y, w, h }`, the area's centre and rect. Every village gets `area` (its rect) next to block, plan, accent, origin, plaza.
 * The square is a zero rect at the centre of the first village's block: there is no shared hub between the areas.
 * @returns {{ villages: object[], square: object, parks: object[] }}
 */
export function placeApart(villages, plans, persisted, mod, opts) {
  const A = apartOf(mod);
  if (A.plot) return placePlots(villages, plans, persisted, mod, A, opts);
  const { now, gap0, reserveMs, accents } = opts, COMPACT = compactOn(mod);
  persisted.blocks ||= {};
  persisted.lots ||= {};
  const B = persisted.blocks, shown = new Set(villages.map(v => v.name));
  const held = n => B[n] && !B[n].away && (shown.has(n) || now - (B[n].seen || 0) < reserveMs);
  const areaOf = n => { const a = B[n]?.apart; return a && [a.x, a.y, a.w, a.h].every(Number.isInteger) ? { x: a.x, y: a.y, w: a.w, h: a.h } : null; };
  const sizeOf = pv => { const p = plans.get(pv.name); return areaSize(p.w, p.h, (pv.homes || []).length, A); };
  // the areas each settlement stands in: kept ones first, then the ones that must look again, then newcomers by name
  const placed = new Map();
  const others = self => [...placed.entries()].filter(([n]) => n !== self).map(([, r]) => r)
    .concat(Object.keys(B).filter(n => n !== self && !placed.has(n) && !shown.has(n) && held(n)).map(areaOf).filter(Boolean));
  const kept = [], move = [], at = new Map();
  for (const pv of villages) {
    const rec = B[pv.name], a = rec?.apart;
    if (!rec || rec.away || !a || !Number.isInteger(a.cx) || !Number.isInteger(a.cy)) { move.push(pv); continue; }
    const p = plans.get(pv.name), s = sizeOf(pv);
    kept.push({ pv, s, cx: a.cx, cy: a.cy, area: areaAt(a.cx, a.cy, p.w, p.h, s).area, same: a.w === s.w && a.h === s.h,
      spread: !(a.g >= A.gap) });
  }
  // A kept area stays where it is. It looks again when it grows to within the gap of another; kept sizes go first, so of
  // two that come too close the grown one moves.
  // Placed for a smaller gap: spread every standing area (shown or held) out from their middle at once, so the
  // arrangement stays and none takes a new place round the cluster.
  const hidden = Object.keys(B).filter(n => !shown.has(n) && held(n) && areaOf(n) && Number.isInteger(B[n].apart.cx));
  if (kept.some(k => k.spread) || hidden.some(n => !(B[n].apart.g >= A.gap))) {
    const items = kept.map(k => ({ cx: k.cx, cy: k.cy, area: k.area }))
      .concat(hidden.map(n => ({ cx: B[n].apart.cx, cy: B[n].apart.cy, area: areaOf(n) })));
    const c = spreadOut(items, A.gap, A.step);
    kept.forEach((k, i) => {
      const [x, y] = c[i], dx = x - k.cx, dy = y - k.cy;
      k.cx = x; k.cy = y; k.area = { ...k.area, x: k.area.x + dx, y: k.area.y + dy }; k.spread = false;
    });
    hidden.forEach((n, j) => {
      const a = B[n].apart, [x, y] = c[kept.length + j], dx = x - a.cx, dy = y - a.cy;
      B[n].apart = { ...a, cx: x, cy: y, x: a.x + dx, y: a.y + dy, g: A.gap };
      if (Number.isInteger(B[n].x)) { B[n].x += dx; B[n].y += dy; }
    });
  }
  kept.sort((a, b) => Number(b.same) - Number(a.same) || byName(a.pv, b.pv));
  for (const k of kept) {
    const near_ = others(k.pv.name);
    if (near_.some(o => near(k.area, o, A.gap))) { move.push(k.pv); continue; }
    placed.set(k.pv.name, k.area); at.set(k.pv.name, [k.cx, k.cy, k.s]);
  }
  move.sort((a, b) => (B[a.name]?.apart ? 0 : 1) - (B[b.name]?.apart ? 0 : 1) || byName(a, b));
  for (const pv of move) {
    const p = plans.get(pv.name), s = sizeOf(pv);
    const [cx, cy] = freeCentre(pv.name, p.w, p.h, s, others(pv.name), A);
    placed.set(pv.name, areaAt(cx, cy, p.w, p.h, s).area); at.set(pv.name, [cx, cy, s]);
  }
  // records, accents and the per-village site
  const sites = new Map();
  for (const pv of villages) {
    const name = pv.name, p = plans.get(name), [cx, cy, s] = at.get(name);
    const { block: r, area } = areaAt(cx, cy, p.w, p.h, s);
    let b = B[name];
    if (!b) {
      const used = Object.keys(B).filter(n => held(n) && areaOf(n) && near(areaOf(n), area, A.gap + gap0 + 4)).map(n => B[n].acc);
      const tally = i => Object.values(B).filter(o => o.acc === i).length;
      const acc = accents.map((_, i) => i).filter(i => !used.includes(i)).sort((i, j) => tally(i) - tally(j) || i - j)[0] ?? 0;
      b = B[name] = { ...r, acc };
    } else { delete b.away; Object.assign(b, r); }
    b.apart = { cx, cy, x: area.x, y: area.y, w: area.w, h: area.h, g: A.gap };   // g: the gap it is spaced for
    Object.assign(b, { tier: pv.tier, gt: pv.gt, cap: pv.cap, crowns: pv.crowns ?? 1, seen: now });
    if (COMPACT) { b.fit = FIT_VERSION; if (pv.low) b.low = { since: pv.low.since, peak: pv.low.peak }; else delete b.low; }
    if (typeof p.chain === 'string') b.nest = p.chain; else delete b.nest;
    const plaza = { x: b.x + p.plaza.x, y: b.y + p.plaza.y, w: p.plaza.w, h: p.plaza.h };
    sites.set(name, { ...pv, block: b, plan: p, accent: accents[b.acc % accents.length], origin: { x: b.x, y: b.y }, plaza,
      cx: plaza.x + (plaza.w >> 1), cy: plaza.y + (plaza.h >> 1), area });
  }
  // a record from the shared layout that no longer stands anywhere is sent away when an area covers it
  for (const n of Object.keys(B)) if (!shown.has(n) && !held(n) && !B[n].away && [...placed.values()].some(a => near(a, B[n], 0))) B[n].away = true;
  const vs = villages.map((pv, index) => Object.assign(sites.get(pv.name), { index }));
  if (COMPACT) persisted.fit = FIT_VERSION;
  const first = vs[0]?.block;
  const square = first ? { x: first.x + (first.w >> 1), y: first.y + (first.h >> 1), w: 0, h: 0 } : { x: 0, y: 0, w: 0, h: 0 };
  const parks = Object.keys(B).filter(n => !shown.has(n) && held(n)).map(n => B[n]);
  return { villages: vs, square, parks };
}
/** The fixed slot set of a plot world: SLOTS centres [[cx, cy], ...], nearest the origin first, the same on every host
 *  (integer maths only, no trig, so every JS engine gets the same points). A blue-noise set: each slot is drawn round
 *  one already taken, leaving between `gap` and gap + spread tiles of open ground to it, and is kept only where its plot
 *  keeps `gap` tiles from every other plot. `colour` gives each slot an accent index that differs from every slot
 *  within two plots of it. Memoised per plot, gap, spread and step. */
export const SLOTS = 320;
const slotMemo = new Map();
export function plotSlots(A) {
  const key = `${A.plot}|${A.gap}|${A.spread}|${A.step}`;
  let m = slotMemo.get(key);
  if (m) return m;
  const [W, H] = A.plot, S = A.step, snap = v => (Math.round(v / S) * S) || 0;
  // open tiles between two plots centred on a and b (negative: they overlap)
  const sep = (a, b) => Math.max(Math.abs(a[0] - b[0]) - W, Math.abs(a[1] - b[1]) - H);
  const pts = [[0, 0]];
  let seed = hash(`slots:${key}`) || 1;
  const rnd = n => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed % n; };
  for (let k = 0; pts.length < SLOTS && k < pts.length; k++) {
    const [px, py] = pts[k];
    for (let t = 0; t < 40 && pts.length < SLOTS; t++) {
      // a candidate beside slot k: past it on one axis by a plot plus gap..gap + spread, anywhere along the other
      const across = rnd(2), d = A.gap + rnd(A.spread + 1), sx = rnd(2) ? 1 : -1, sy = rnd(2) ? 1 : -1;
      const c = across ? [snap(px + sx * (W + d)), snap(py + sy * rnd(H + d + 1))] : [snap(px + sx * rnd(W + d + 1)), snap(py + sy * (H + d))];
      if (pts.every(q => sep(c, q) >= A.gap)) pts.push(c);
    }
  }
  pts.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
  // accents: greedy, nearest the origin first, none shared with a slot within two plots
  const colour = [];
  for (let i = 0; i < pts.length; i++) {
    const used = new Set();
    for (let j = 0; j < i; j++) if (sep(pts[i], pts[j]) < 2 * Math.max(W, H)) used.add(colour[j]);
    let c = 0; while (used.has(c)) c++;
    colour.push(c);
  }
  m = { pts, colour };
  slotMemo.set(key, m);
  return m;
}

/** The slots a handle tries, in order: its home (a hash of the handle over the first HOME slots, the ones nearest the
 *  origin), then every other slot by its distance from the home, so a handle that loses its home stays near it.
 *  Depends on the handle and the slot set only. */
export const HOME = 8;
const nearMemo = new WeakMap();
export function slotOrder(name, pts) {
  const home = hash(`slot:${name}`) % Math.min(HOME, pts.length);
  let byHome = nearMemo.get(pts);
  if (!byHome) nearMemo.set(pts, byHome = new Map());
  let out = byHome.get(home);
  if (!out) {
    const [hx, hy] = pts[home], d = k => (pts[k][0] - hx) ** 2 + (pts[k][1] - hy) ** 2;
    out = pts.map((_, k) => k).sort((a, b) => d(a) - d(b) || a - b);
    byHome.set(home, out);
  }
  return out;
}

/** placeApart with a plot (see the header): centres from the names on show only; no placement is stored. */
function placePlots(villages, plans, persisted, mod, A, { now, accents, places = [] }) {
  const COMPACT = compactOn(mod);
  persisted.blocks ||= {};
  persisted.lots ||= {};
  const B = persisted.blocks, { pts, colour } = plotSlots(A), taken = new Set(), at = new Map(), slotOf = new Map();
  // every name the input knows (`places`, on show or not) first, then the ones on show that it does not know, each group
  // in name order: of two that want one slot, the first keeps it and the other tries its next one. So a known name keeps
  // its slot whoever comes and goes; only an unknown one (no island of its own yet) can lose its slot to another.
  const known = [...new Set(Array.isArray(places) ? places : [])].sort();
  const names = [...known, ...villages.map(v => v.name).filter(n => !known.includes(n)).sort()];
  for (const name of names) {
    const k = slotOrder(name, pts).find(s => !taken.has(s));
    if (k === undefined) throw new Error(`placePlots: more than ${pts.length} settlements`);
    taken.add(k); slotOf.set(name, k); at.set(name, pts[k]);
  }
  const order = [...villages].sort(byName);
  const size = { w: A.plot[0], h: A.plot[1], fixed: true };
  const sites = new Map();
  for (const pv of order) {
    const name = pv.name, p = plans.get(name), [cx, cy] = at.get(name);
    const { block: r, area } = areaAt(cx, cy, p.w, p.h, size);
    const acc = colour[slotOf.get(name)] % accents.length;   // the slot's accent: neighbouring slots differ
    const b = B[name] ||= {};
    delete b.away; delete b.apart;   // a saved placement is not read, and none is kept
    Object.assign(b, r, { acc });
    Object.assign(b, { tier: pv.tier, gt: pv.gt, cap: pv.cap, crowns: pv.crowns ?? 1, seen: now });
    if (COMPACT) { b.fit = FIT_VERSION; if (pv.low) b.low = { since: pv.low.since, peak: pv.low.peak }; else delete b.low; }
    if (typeof p.chain === 'string') b.nest = p.chain; else delete b.nest;
    const plaza = { x: b.x + p.plaza.x, y: b.y + p.plaza.y, w: p.plaza.w, h: p.plaza.h };
    sites.set(name, { ...pv, block: b, plan: p, accent: accents[acc % accents.length], origin: { x: b.x, y: b.y }, plaza,
      cx: plaza.x + (plaza.w >> 1), cy: plaza.y + (plaza.h >> 1), area, core: coreOf(area, A) });
  }
  // a stored placement of a settlement not on show is dropped too
  for (const k of Object.keys(B)) if (!sites.has(k)) delete B[k].apart;
  const vs = villages.map((pv, index) => Object.assign(sites.get(pv.name), { index }));
  if (COMPACT) persisted.fit = FIT_VERSION;
  const first = vs[0]?.block;
  const square = first ? { x: first.x + (first.w >> 1), y: first.y + (first.h >> 1), w: 0, h: 0 } : { x: 0, y: 0, w: 0, h: 0 };
  return { villages: vs, square, parks: [] };
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
