// The separate layout (WorldInput.layout 'apart'): every settlement gets its own area, with open ground of at least
// `gap` tiles between two areas, instead of packing every block round the shared square. Pure, no DOM, no clock.
// The engine only places the areas; the world's layout hook decides what an area looks like (LayoutInput.apart).
//
// Placement (placeApart):
//   - An area is the block grown by `reach` tiles on each side. reach grows with the settlement's homes and each side is
//     clamped to `side` (never below the block plus reach[0] on each side), so a settlement's area scales with its homes.
//   - A settlement keeps its area centre once it has one (persisted.blocks[name].apart). A block that grows or shrinks
//     stays centred there. Only when its new area would come within `gap` of another held area does it look again.
//   - A newcomer takes the free centre nearest the origin on a lattice of `step` tiles. Ties go by an order seeded by
//     the settlement's name, so placement does not depend on the input order. Newcomers are placed in name order.
//   - Nothing ever moves a settlement that already has a centre: an arrival only takes free ground, and a settlement
//     that leaves keeps its area for mod.rules.layout.reserveMs (like a hidden block in the shared layout).
import { hash } from '../core/rng.js';
import { near } from '../mod/kit/layout.js';
import { FIT_VERSION, compactOn } from './fit.js';

/** Defaults for mod.rules.layout.apart (every field optional). reach: [min, max] tiles round the block; per: homes
 *  per extra tile of reach; side: [min, max] area side in tiles; gap: tiles between two areas; step: lattice step. */
export const APART = Object.freeze({ reach: Object.freeze([4, 7]), per: 3, side: Object.freeze([26, 60]), gap: 4, step: 2 });

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
/** The resolved apart constants of a mod (APART for each missing field). Throws on a malformed field. */
export function apartOf(mod) {
  const a = mod?.rules?.layout?.apart;
  if (a == null) return APART;
  const pair = (v, max) => Array.isArray(v) && v.length === 2 && int(v[0], 1, max) && int(v[1], v[0], max);
  const out = { ...APART, ...a };
  if (!pair(out.reach, 64) || !pair(out.side, 512) || !int(out.per, 1, 64) || !int(out.gap, 0, 64) || !int(out.step, 1, 16))
    throw new Error(`engine: mod ${mod?.id ?? '?'} rules.layout.apart must be { reach?: [min, max], per?, side?: [min, max], gap?, step? } (integers)`);
  return out;
}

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
  return { block, area: { x: block.x - ((size.w - w) >> 1), y: block.y - ((size.h - h) >> 1), w: size.w, h: size.h } };
}

/** The lattice centre nearest the origin where a w x h block with this area size keeps `gap` from every rect in
 *  `taken`. Ties (same distance) go by an order seeded by `name`. Rings of growing Chebyshev radius; once a ring has a
 *  free centre, the rings out to ceil(k * sqrt 2) are searched too, so the Euclidean nearest wins. */
export function freeCentre(name, w, h, size, taken, A = APART) {
  const S = A.step, seed = hash(`apart:${name}`), turn = seed & 3, flip = (seed >> 2) & 1;
  const blocked = (cx, cy) => { const { area } = areaAt(cx, cy, w, h, size); return taken.some(o => near(area, o, A.gap)); };
  let best = null, stopAt = Infinity;
  const look = (i, j, k, n) => {
    // the name's own turn of the ring: the same distances, a different first pick
    let a = i, b = j;
    for (let t = 0; t < turn; t++) [a, b] = [-b, a];
    if (flip) a = -a;
    const cx = a * S || 0, cy = b * S || 0;   // no -0
    if (blocked(cx, cy)) return;
    const d = cx * cx + cy * cy, o = (n + seed) % Math.max(1, 8 * k);
    if (!best || d < best.d || (d === best.d && o < best.o)) best = { cx, cy, d, o };
  };
  for (let k = 0; k <= stopAt && k <= 4096; k++) {
    if (k === 0) look(0, 0, 0, 0);
    else {
      let n = 0;
      for (let i = -k; i < k; i++) look(i, -k, k, n++);
      for (let j = -k; j < k; j++) look(k, j, k, n++);
      for (let i = k; i > -k; i--) look(i, k, k, n++);
      for (let j = k; j > -k; j--) look(-k, j, k, n++);
    }
    if (best && stopAt === Infinity) stopAt = Math.ceil(k * Math.SQRT2);
  }
  if (!best) throw new Error(`placeApart: no room for a ${w}x${h} block`);
  return [best.cx, best.cy];
}

/**
 * placeBlocks for the separate layout (sites.js calls it when the input asks for it). Same bookkeeping as the shared
 * placement (persisted.blocks: rect, accent, tier, cap, crowns, seen, fit, nest; repack is not used here) plus
 * `apart: { cx, cy, x, y, w, h }`, the area's centre and rect. Every village gets `area` (its rect) next to block, plan, accent, origin, plaza.
 * The square is a zero rect at the centre of the first village's block: there is no shared hub between the areas.
 * @returns {{ villages: object[], square: object, parks: object[] }}
 */
export function placeApart(villages, plans, persisted, mod, { now, gap0, reserveMs, accents }) {
  const A = apartOf(mod), COMPACT = compactOn(mod);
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
    kept.push({ pv, s, cx: a.cx, cy: a.cy, area: areaAt(a.cx, a.cy, p.w, p.h, s).area, same: a.w === s.w && a.h === s.h });
  }
  // an area that kept its size stays; one that grew stays when it is still clear of the others, else it looks again
  kept.sort((a, b) => Number(b.same) - Number(a.same) || byName(a.pv, b.pv));
  for (const k of kept) {
    if (!k.same && others(k.pv.name).some(o => near(k.area, o, A.gap))) { move.push(k.pv); continue; }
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
    b.apart = { cx, cy, x: area.x, y: area.y, w: area.w, h: area.h };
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
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
