// The renderer side of the art kit (engine/mod/kit/art.js): a world's own building, prop, hull, decor and mover art.
// Off by default: with no world art in the view, createArtKit returns null and the renderer draws as before.
// Each settlement draws with the kit of the world that draws its look (its skin world, else the page world), so one
// settlement can wear a kit while its neighbours keep the default art.
//
//   createArtKit({ world, mod, resolve }) -> ArtKitView | null
//     modelOf(obj) -> string | null            the sprite model of a static object the kit draws ('kit:<world>/<name>...')
//     raster(obj, lit, style) -> raster result | null   as raster.js rasterize(); its emissive image is glowOf(img)
//     decor() -> object[]                      extra look-only static objects (props of the kit), made once per world; a
//                                              decor object with `clear` hides the world's own low props on its tiles
//     frame(actor, lit, hl) -> { img, pivot, len? } | null   a hull (token) or a mover car, by the kit of its place
//     withMovers(frame) -> frame               the frame with the movers' cars (at frame.moverT, else frame.t) and the berth art of the held
//                                              berths (frame.berths) added to its actors
//     drawEmissive(g, list, rect, night, dark, drawnItems, only?)   the emissive pixels of the drawn slices, hulls and movers, over the
//                                              veil; only: rects (1x world px) outside which no hull or car glow is drawn
//     release()                                drop the emissive canvases
// Pure apart from canvases: positions come from the frame's time (frame.moverT, the host's mover clock, else frame.t,
// the sim time); nothing here reads a clock.
import { toScreen } from '../engine/index.js';
import { createCanvas, measureBounds, PAD } from './art/raster.js';
import { READ } from './art/alpha.js';
import { sliceBody } from './slice.js';

const HEADS = ['E', 'S', 'W', 'N'];
// Berth art. A berth names the north corner tile of SPAN tiles of water along its facing axis (x for engine facing 0 SE
// and 2 NW, y for 1 SW and 3 NE); its hull lies on their middle. The bay is drawn `len` tiles long (the hull's keel,
// craft.len), centred on that middle, from its own north corner. The berth actor stands on the berth tile's centre, so
// the pivot is the bay art's point at that tile centre: (8 px across, a px along) in art px, a = 16 (0.5 - (SPAN - len) / 2),
// through the art's view (sx = x - y, sy = (x + y) / 2), plus the module's own (0, 0).
const SPAN = 3;
const OFF = (dir, len) => { const a = 16 * (0.5 - (SPAN - len) / 2); return dir === 'y' ? [8 - a, (8 + a) / 2] : [a - 8, (8 + a) / 2]; };
const HEX = /^#[0-9a-fA-F]{6}$/;
const glows = new WeakMap();   // sprite image -> its emissive image (same size, same pivot)
/** The emissive image drawn with a kit sprite, or undefined. */
export const glowOf = img => (img ? glows.get(img) : undefined);
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };

// A loop train with stops reaches its speed over RAMP tiles from a stop and brakes over as many into the next: the speed
// follows half a cosine there (no jerk at either end), so the run is v * (1 - cos) / 2 up, constant, and the mirror down.
const RAMP = 2;
/** Arc length run after u seconds of a run of D tiles at top speed v that starts and ends at rest. */
export function runDist(D, v, u) {
  if (!(D > 0) || !(v > 0)) return 0;
  const R = Math.min(RAMP, D / 2), Tr = (2 * R) / v, Tc = (D - 2 * R) / v;
  const up = w => (v / 2) * (w - (Tr / Math.PI) * Math.sin((Math.PI * w) / Tr));
  if (u <= 0) return 0;
  if (u < Tr) return up(u);
  if (u < Tr + Tc) return R + v * (u - Tr);
  return D - up(Math.max(0, 2 * Tr + Tc - u));
}
/** Seconds for runDist's run of D tiles. */
export const runTime = (D, v) => { const R = Math.min(RAMP, D / 2); return (D - 2 * R) / v + (4 * R) / v; };
/** The timetable of a loop train with stops (indices into its line): the front car's arc position at each stop (the
 *  train's middle on the stop), each leg's length and the time it starts; null with no usable stop. */
function stopPlan(m, stops) {
  const n = m.pts.length, mid = ((m.cars - 1) * m.gap) / 2;
  const at = [...new Set(stops.filter(i => Number.isInteger(i) && i >= 0 && i < n).map(i => (((m.cum[i] + mid) % m.L) + m.L) % m.L))].sort((a, b) => a - b);
  if (!at.length || !(m.speed > 0)) return null;
  const segs = [];
  let T = 0;
  at.forEach((s0, k) => {
    const D = k + 1 < at.length ? at[k + 1] - s0 : at[0] + m.L - s0;
    segs.push({ t0: T, s0, D });
    T += m.dwell + runTime(D, m.speed);
  });
  return T > 0 ? { segs, cycle: T } : null;
}

/** Draw one art module into a padded canvas (and its emissive twin). pivot = the module's (0, 0). */
function paint(m, p, style, lit, t = 0) {
  const e = m.extent(p, style);
  if (!(e && e[2] - e[0] > 0 && e[3] - e[1] > 0)) return null;
  const cw = Math.ceil(e[2] - e[0]) + 2 * PAD, ch = Math.ceil(e[3] - e[1]) + 2 * PAD;
  const fx = PAD - Math.floor(e[0]), fy = PAD - Math.floor(e[1]);
  const c = createCanvas(cw, ch), g = c.getContext('2d', READ);
  const ec = m.emissive && lit ? createCanvas(cw, ch) : null, eg = ec ? ec.getContext('2d', READ) : null;
  m.draw(g, p, fx, fy, t, !!lit, style, eg);
  const bounds = measureBounds(g.getImageData(0, 0, cw, ch));
  if (ec) glows.set(c, ec);
  const at = q => (Array.isArray(q) && Number.isFinite(q[0]) ? { x: q[0] + fx, y: q[1] + fy } : null);
  const a = typeof m.anchors === 'function' ? m.anchors(p, style) || {} : {};
  const anchors = {};
  for (const k of ['door', 'ridge', 'chimney', 'glow']) if (a[k]) anchors[k] = at(a[k]);
  if (Array.isArray(a.windows)) anchors.windows = a.windows.map(at).filter(Boolean);
  return { img: c, bounds, pivot: { x: fx, y: fy }, anchors, classic: false };
}

/**
 * @param {{ world: object, mod: object, resolve: (id: string) => object|null }} o  resolve: a world id -> its resolved mod
 * @returns {object|null} null when no settlement in the world draws with an art kit
 */
export function createArtKit({ world, mod, resolve }) {
  const villages = world?.villages || [];
  const kitOfWorld = id => { try { return id ? resolve(id)?.art ?? null : null; } catch { return null; } };
  const pageKit = mod?.art ?? null;
  // each settlement's kit: its skin world's (a look of its own), else the page world's
  const byName = new Map();
  for (const v of villages) byName.set(v.name, v.skinWorld ? kitOfWorld(v.skinWorld) : pageKit);
  if (!pageKit && ![...byName.values()].some(Boolean)) return null;
  const areaOf = v => v.area ?? v.block;
  // the settlement whose ground holds a tile, else the nearest one within NEAR tiles (a berth lies off the coast)
  const NEAR = 10;
  const villageAt = (x, y) => {
    let best = null, bd = NEAR + 1;
    for (const v of villages) {
      const r = areaOf(v); if (!r) continue;
      const d = Math.max(r.x - x, x - (r.x + r.w - 1), r.y - y, y - (r.y + r.h - 1), 0);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  };
  const kitAt = (x, y) => { const v = villageAt(x, y); return v ? byName.get(v.name) ?? null : pageKit; };
  const kitOf = obj => (obj?.project != null && byName.has(obj.project) ? byName.get(obj.project) : kitAt(obj.tx, obj.ty));

  // ---- static objects
  const memo = new Map();   // obj.id -> model | null (per world)
  const salt = obj => fnv(String(obj.id)) % 7;   // per-object variety on top of the variant (also in the sprite key)
  // homes per settlement (its buildings): art may scale with it (a busy settlement, a taller skyline)
  const homes = new Map();
  for (const o of world?.objects?.values?.() ?? []) if (o.kind === 'building' && o.project != null) homes.set(o.project, (homes.get(o.project) | 0) + 1);
  const tierOf = obj => { const v = obj?.project != null ? villages.find(x => x.name === obj.project) : null; return v?.style?.tier ?? v?.tier ?? 0; };
  // core: how far an object stands from its settlement's centre, 0 at the centre to 1 at its farthest building (the
  // density gradient: a kit may draw its tallest art in the core and low art at the fringe)
  const coreOf = obj => {
    const v = obj?.project != null ? villages.find(x => x.name === obj.project) : villageAt(obj.tx | 0, obj.ty | 0);
    const b = v?.block ?? v?.area;
    if (!b || !(b.w > 0 && b.h > 0)) return 1;
    const cx = Number.isFinite(v.cx) ? v.cx : b.x + b.w / 2, cy = Number.isFinite(v.cy) ? v.cy : b.y + b.h / 2;
    const d = o => Math.max(Math.abs((o.tx ?? 0) + (o.w ?? 1) / 2 - cx) / (b.w / 2), Math.abs((o.ty ?? 0) + (o.h ?? 1) / 2 - cy) / (b.h / 2));
    // scaled by the farthest building of the settlement: 1 is the edge of what is built, not of the block
    let far = farOf.get(v.name);
    if (far === undefined) {
      far = 0;
      for (const o of world?.objects?.values?.() ?? []) if (o.kind === 'building' && o.project === v.name) far = Math.max(far, d(o));
      farOf.set(v.name, far);
    }
    return Math.min(1, far > 0 ? d(obj) / far : d(obj));
  };
  const farOf = new Map();
  const rankOf = obj => (obj.rank === 'L' || obj.rank === 'M' || obj.rank === 'S' ? obj.rank : null);
  /** What a kit's model choice may read of an object (models entries may be functions of it). */
  const infoOf = obj => Object.freeze({ model: obj.model, kind: obj.kind, rank: rankOf(obj), tier: tierOf(obj), homes: homes.get(obj.project) | 0,
    core: coreOf(obj), w: obj.w | 0 || 1, h: obj.h | 0 || 1, site: obj.data?.owner === 'pr' && !!obj.data?.building, hash: fnv(String(obj.id)) });
  function pick(kit, obj) {
    if (obj.kit) return obj.kit;   // a decor object names its art itself
    if (isCleared(obj)) return { name: '', building: false };   // under a decor object that clears its ground
    const site = obj.data?.owner === 'pr' && !!obj.data?.building;
    let n = site && kit.site ? kit.site : kit.models?.[obj.model] ?? (obj.kind === 'building' ? kit.models?.['*'] : undefined);
    if (typeof n === 'function') { try { n = n(infoOf(obj)); } catch { n = undefined; } }
    if (Array.isArray(n)) n = n.length ? n[fnv(String(obj.id)) % n.length] : undefined;
    if (n === undefined || n === null) return null;
    if (n === '') return { name: '', building: false };
    if (obj.kind === 'building' && kit.buildings?.[n]) return { name: n, building: true };
    return kit.props?.[n] ? { name: n, building: false } : null;
  }
  function modelOf(obj) {
    if (!obj) return null;
    let m = memo.get(obj.id);
    if (m !== undefined) return m;
    const kit = kitOf(obj), p = kit ? pick(kit, obj) : null;
    m = p ? `kit:${kit.owner}/${p.name}${obj.kit ? '' : `~${salt(obj)}`}${p.building ? `@t${tierOf(obj)}h${homes.get(obj.project) | 0}r${rankOf(obj) ?? '-'}c${Math.round(coreOf(obj) * 8)}` : ''}` : null;
    memo.set(obj.id, m);
    return m;
  }
  function raster(obj, lit, style) {
    const kit = kitOf(obj), p = kit ? pick(kit, obj) : null;
    if (!p) return null;
    if (p.name === '') return { empty: true, img: null };
    const st = style && typeof style === 'object' ? style : null;
    const v = Math.abs(obj.variant | 0) + (obj.kit ? 0 : salt(obj));
    if (p.building) {
      const site = obj.data?.owner === 'pr' && !!obj.data?.building;
      return paint(kit.buildings[p.name], { w: obj.w | 0 || 1, h: obj.h | 0 || 1, v, tier: tierOf(obj), homes: homes.get(obj.project) | 0, site, door: obj.door ?? null,
        model: obj.model, rank: rankOf(obj), core: Math.round(coreOf(obj) * 8) / 8 }, st, lit);
    }
    const dir = obj.run?.dir ?? obj.dir ?? ((obj.h | 0) > (obj.w | 0) ? 'y' : 'x'), len = obj.run?.len ?? obj.len ?? Math.max(obj.w | 0 || 1, obj.h | 0 || 1);
    return paint(kit.props[p.name], { kind: p.name, v: obj.kit ? obj.variant | 0 : v, dir, len, w: obj.w, h: obj.h }, st, lit);
  }

  // ---- decor: the kits' extra static objects, per settlement
  const LAND = landOf(world);
  let decorList = null, cleared = null;
  // a world's own low objects (a tree, a prop, a decal; never a building or a venue's own object) wholly on tiles that a
  // decor object with `clear` covers draw nothing: a kit may pave a yard over the countryside (look only)
  const CLEARABLE = new Set(['tree', 'prop', 'decal']);
  function isCleared(obj) {
    if (!CLEARABLE.has(obj.kind) || obj.data?.owner === 'pr' || obj.data?.venue != null) return false;
    decor();
    if (!cleared.size) return false;
    for (let j = 0; j < Math.max(1, obj.h | 0); j++) for (let i = 0; i < Math.max(1, obj.w | 0); i++) if (!cleared.has(`${(obj.tx | 0) + i},${(obj.ty | 0) + j}`)) return false;
    return true;
  }
  function decor() {
    if (decorList) return decorList;
    decorList = []; cleared = new Set();
    for (const v of villages) {
      const kit = byName.get(v.name);
      if (typeof kit?.decor !== 'function') continue;
      let list = [];
      try { list = kit.decor(world, v, LAND) || []; } catch { list = []; }
      list.forEach((d, i) => {
        if (!d || !kit.props?.[d.model] || !Number.isFinite(d.tx) || !Number.isFinite(d.ty)) return;
        if (d.clear) for (let j = 0; j < Math.max(1, d.h | 0); j++) for (let k = 0; k < Math.max(1, d.w | 0); k++) cleared.add(`${(d.tx | 0) + k},${(d.ty | 0) + j}`);
        decorList.push({ id: `kit:${v.name}:${i}`, kind: d.floor ? 'decal' : 'prop', model: `kit:${kit.owner}/${d.model}`, kit: { name: d.model, building: false },
          tx: d.tx, ty: d.ty, w: d.w ?? 1, h: d.h ?? 1, z: d.z ?? 8, variant: d.v | 0, project: v.name, styleKey: '', ...(d.dir === 'x' || d.dir === 'y' ? { dir: d.dir } : {}), ...(d.floor ? { walk: 'floor' } : {}) });
      });
    }
    return decorList;
  }

  // ---- actors: hulls and movers
  const frames = new Map(), hullKit = new Map();   // hullKit: actor id -> the kit of the settlement it berths at
  function actorFrame(a, lit, hl) {
    if (a.kind === 'mover' && a.berthArt) {
      // a berth's own art (craft.berth) under the hull that holds it: a bay one keel long round the hull (OFF above)
      const kit = a.kitRef, m = kit?.craft?.berth;
      if (!m) return null;
      const len = Math.min(SPAN, Math.max(1, Math.round(kit.craft.len) || SPAN));
      const dir = (a.face | 0) & 1 ? 'y' : 'x', key = `b|${kit.owner}|${a.face & 3}|${a.row | 0}|${len}|${a.n | 0}|${lit ? 1 : 0}`;
      let f = frames.get(key);
      if (f === undefined) {
        const r = paint(m, { kind: 'berth', v: a.n | 0, n: a.n | 0, dir, len, face: a.face & 3, row: a.row | 0 }, null, lit), [ox, oy] = OFF(dir, len);
        f = r ? { img: r.img, pivot: { x: r.pivot.x + ox, y: r.pivot.y + oy } } : null;
        frames.set(key, f);
      }
      return f;
    }
    if (a.kind === 'mover') {
      const kit = a.kitRef, m = kit?.props?.[a.model];
      if (!m) return null;
      // a line mover draws one frame per heading of its own (a.heads) and bank; a tile-path mover one per 'E'|'S'|'W'|'N'
      const head = HEADS[(a.face | 0) & 3], n = a.heads | 0, h = n ? ((a.head | 0) % n + n) % n : 0, bank = n ? Math.sign(a.bank | 0) : 0;
      const key = `m|${kit.owner}|${a.model}|${n ? `${h}/${n}|${bank}` : head}|${a.car | 0}|${lit ? 1 : 0}`;
      let f = frames.get(key);
      if (f === undefined) {
        const p = n ? { kind: a.model, v: 0, head, car: a.car | 0, dir: h, heads: n, ang: (h * 2 * Math.PI) / n, bank } : { kind: a.model, v: 0, head, car: a.car | 0 };
        const r = paint(m, p, null, lit);
        f = r ? { img: r.img, pivot: { x: r.pivot.x, y: r.pivot.y + (a.z | 0) } } : null;
        frames.set(key, f);
      }
      return f;
    }
    if (a.kind !== 'token') return null;
    let kit = hullKit.get(a.id);
    if (kit === undefined) hullKit.set(a.id, kit = kitAt(Math.floor(a.x), Math.floor(a.y)));
    const m = kit?.craft?.token;
    if (!m) return null;
    const head = HEADS[(a.face | 0) & 3], accent = HEX.test(a.tint ?? '') ? a.tint : null, flag = HEX.test(a.flag ?? '') ? a.flag : null;
    const crates = Number.isFinite(a.load) ? Math.round(Math.min(1, Math.max(0, a.load)) * 6) : 0;
    const key = `t|${kit.owner}|${head}|${accent}|${flag}|${crates}|${hl ? 1 : 0}|${lit ? 1 : 0}`;
    let f = frames.get(key);
    if (f === undefined) {
      const r = paint(m, { head, accent, flag, crates, hl: !!hl, v: fnv(String(a.item ?? a.id)) }, null, lit);
      f = r ? { img: r.img, pivot: r.pivot, len: kit.craft.len } : null;
      if (frames.size > 512) frames.clear();
      frames.set(key, f);
    }
    return f;
  }

  const anyBerthArt = [pageKit, ...byName.values()].some(k => !!k?.craft?.berth);
  const movers = [];
  for (const v of villages) {
    const kit = byName.get(v.name);
    if (typeof kit?.movers !== 'function') continue;
    let list = [];
    try { list = kit.movers(world, v, LAND) || []; } catch { list = []; }
    for (const m of list) {
      if (!m || !kit.props?.[m.model]) continue;
      const base = { id: `mover:${v.name}:${m.id}`, kit, model: m.model, speed: +m.speed || 1, cars: Math.max(1, m.cars | 0 || 1), gap: +m.gap || 1, z: m.z | 0, phase: +m.phase || 0 };
      if (Array.isArray(m.line)) {
        // a continuous line (float tiles), arc-length parameterised: closed (a loop) or open (a shuttle, there and back)
        const pts = m.line.filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).map(([x, y]) => [+x, +y]);
        if (pts.length < 2) continue;
        const closed = !m.shuttle && m.closed !== false, n = pts.length, cum = new Float64Array(n + 1);
        for (let i = 1; i <= n; i++) { const a = pts[i - 1], b = pts[closed ? i % n : Math.min(i, n - 1)]; cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
        const L = closed ? cum[n] : cum[n - 1];
        if (!(L > 0)) continue;
        const mv = { ...base, line: true, pts, cum, L, closed, dwell: Math.max(0, +m.dwell || 0), heads: [4, 8, 16, 32].includes(m.heads) ? m.heads : 16, bank: m.bank !== false };
        if (closed && Array.isArray(m.stops)) mv.plan = stopPlan(mv, m.stops);
        movers.push(mv);
        continue;
      }
      if (!Array.isArray(m.path) || m.path.length < 2) continue;
      const pts = m.path.map(([x, y]) => [x + 0.5, y + 0.5]), cum = [0];
      for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; cum.push(cum[i - 1] + Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])); }
      movers.push({ ...base, pts, cum, L: cum[pts.length] });
    }
  }
  /** The point of a line mover at arc length s (wrapped on a closed line, clamped on an open one), into o[0..1]. */
  function pointAt(m, s, o) {
    if (m.closed) s = ((s % m.L) + m.L) % m.L; else s = Math.max(0, Math.min(m.L, s));
    const n = m.pts.length, last = m.closed ? n - 1 : n - 2;
    let lo = 0, hi = last;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (m.cum[mid] <= s) lo = mid; else hi = mid - 1; }
    const a = m.pts[lo], b = m.pts[m.closed ? (lo + 1) % n : lo + 1], seg = m.cum[lo + 1] - m.cum[lo] || 1, k = Math.max(0, Math.min(1, (s - m.cum[lo]) / seg));
    o[0] = a[0] + (b[0] - a[0]) * k; o[1] = a[1] + (b[1] - a[1]) * k;
    return o;
  }
  const P0 = [0, 0], P1 = [0, 0], TAU = 2 * Math.PI;
  const CAR_HALF = 0.5;   // half a line car's body, in tiles (art/movers: 16 px long)
  /** The heading (radians) of a line mover at s: the chord over +-r, so a car turns with its bogies. */
  function angleAt(m, s, r) {
    pointAt(m, s + r, P0); pointAt(m, s - r, P1);
    return Math.atan2(P0[1] - P1[1], P0[0] - P1[0]);
  }
  /** Where a shuttle's rear car is at time t (0..U) and which way it runs (+1, -1): eased runs with a dwell at each end. */
  function shuttleAt(m, t) {
    const U = Math.max(0, m.L - (m.cars - 1) * m.gap), run = U / m.speed, cyc = 2 * (run + m.dwell);
    if (!(U > 0) || !(cyc > 0)) return [0, 1];
    let q = (((t + m.phase) % cyc) + cyc) % cyc;
    const ease = k => k * k * (3 - 2 * k);
    if (q < run) return [U * ease(q / run), 1];
    q -= run;
    if (q < m.dwell) return [U, 1];
    q -= m.dwell;
    if (q < run) return [U * (1 - ease(q / run)), -1];
    return [0, -1];
  }
  /** Where a loop train with stops has its front car at time t: dwell at a stop, then an eased run to the next. */
  function stopAt(m, t) {
    const { segs, cycle } = m.plan;
    const q = (((t + m.phase) % cycle) + cycle) % cycle;
    let i = segs.length - 1;
    while (i > 0 && segs[i].t0 > q) i--;
    const sg = segs[i], u = q - sg.t0;
    return u < m.dwell ? sg.s0 : sg.s0 + runDist(sg.D, m.speed, u - m.dwell);
  }
  /** The cars of a line mover at time t, pushed onto out. */
  function lineCars(m, t, out) {
    let s0, dirn = 1;
    if (m.plan) s0 = stopAt(m, t);
    else if (m.closed) s0 = t * m.speed + m.phase;
    else { const [u, d] = shuttleAt(m, t); dirn = d; s0 = u + (m.cars - 1) * m.gap; }
    const step = TAU / m.heads;
    for (let c = 0; c < m.cars; c++) {
      // car c keeps its place in the train (its id); its role (front, middle, rear) follows the direction of travel
      const s = s0 - c * m.gap, role = dirn > 0 ? c : m.cars - 1 - c;
      pointAt(m, s, P0);
      const x = P0[0], y = P0[1];
      let ang = angleAt(m, s, 0.4) + (dirn < 0 ? Math.PI : 0);
      let bank = 0;
      if (m.bank) {
        let d = angleAt(m, s + 0.6, 0.3) - angleAt(m, s - 0.6, 0.3);
        d = ((d + 3 * Math.PI) % TAU) - Math.PI;
        bank = d * dirn > 0.12 ? 1 : d * dirn < -0.12 ? -1 : 0;
      }
      ang = ((ang % TAU) + TAU) % TAU;
      const face = Math.round(ang / (Math.PI / 2)) & 3;
      // its body (the art is one tile long: +-half a tile along the line): the renderer keys each 16-px strip of the car by
      // the frontmost tile of its body there (slice.js sliceBody), so it draws over its own line's piece of that tile
      const body = [pointAt(m, s - CAR_HALF, [0, 0]), pointAt(m, s + CAR_HALF, [0, 0])];
      out.push({ id: `${m.id}:${c}`, kind: 'mover', model: m.model, kitRef: m.kit, car: role === 0 ? 0 : role === m.cars - 1 ? 2 : 1, z: m.z,
        x, y, face, head: Math.round(ang / step) % m.heads, heads: m.heads, bank, flags: 0, body });
    }
  }
  /** The cars of every mover at time t, as actors (kind 'mover'). */
  function moverActors(t) {
    const out = [];
    for (const m of movers) {
      if (m.line) { lineCars(m, t, out); continue; }
      for (let c = 0; c < m.cars; c++) {
        let s = ((t * m.speed + m.phase - c * m.gap) % m.L + m.L) % m.L, i = 0;
        while (i < m.pts.length - 1 && m.cum[i + 1] <= s) i++;
        const a = m.pts[i], b = m.pts[(i + 1) % m.pts.length], seg = m.cum[i + 1] - m.cum[i] || 1, k = (s - m.cum[i]) / seg;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const face = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : (dy >= 0 ? 1 : 3);
        out.push({ id: `${m.id}:${c}`, kind: 'mover', model: m.model, kitRef: m.kit, car: c === 0 ? 0 : c === m.cars - 1 ? 2 : 1, z: m.z,
          x: a[0] + dx * k, y: a[1] + dy * k, face, flags: 0 });
      }
    }
    return out;
  }
  /** One berth actor per held berth whose settlement's kit draws berths (craft.berth), numbered 1.. in berth order. */
  const berthMemo = { src: null, list: [] };
  function berthActors(berths) {
    if (!anyBerthArt || !berths || typeof berths !== 'object') return [];
    if (berthMemo.src === berths) return berthMemo.list;
    // in the venue's own berth order (its first berth is number 1)
    const venues = Array.isArray(world?.venues) ? world.venues : Object.values(world?.venues ?? {});
    const venueOf = id => venues.find(x => x?.id === id);
    const order = b => { const i = venueOf(b.venue)?.berths?.findIndex?.(x => x?.id === b.berth) ?? -1; return i < 0 ? 1e6 : i; };
    const held = Object.values(berths).filter(b => b && Number.isFinite(b.tx) && Number.isFinite(b.ty))
      .sort((p, q) => String(p.venue).localeCompare(String(q.venue)) || order(p) - order(q) || String(p.berth).localeCompare(String(q.berth)));
    const seen = new Set(), count = new Map(), list = [];
    for (const b of held) {
      const k = `${b.venue}|${b.berth}`;
      if (seen.has(k)) continue;
      seen.add(k);
      // the kit of the venue's owner (a bay out past the edge may lie nearer another settlement), else of where it lies
      const owner = venueOf(b.venue)?.owner, kit = owner != null && byName.has(owner) ? byName.get(owner) : kitAt(b.tx, b.ty);
      if (!kit?.craft?.berth) continue;
      const n = (count.get(b.venue) | 0) + 1; count.set(b.venue, n);
      // just north of the hull's own depth, so the hull draws over its bay
      // row: the quay row of a quay berth ('q<row>.<o>', engine/world/quay.js; 0 at the edge), else 0
      const row = /^q(\d+)\./.exec(String(b.berth))?.[1] | 0;
      list.push({ id: `berth:${k}`, kind: 'mover', berthArt: true, kitRef: kit, n, row, face: b.face | 0, z: 0, x: b.tx + 0.5, y: b.ty + 0.48, flags: 0 });
    }
    berthMemo.src = berths; berthMemo.list = list;
    return list;
  }
  function withMovers(frame) {
    const bays = berthActors(frame.berths);
    if (!movers.length && !bays.length) return frame;
    // frame.moverT: the host's own mover clock (smooth between the sim's steps), else the sim time
    const mt = Number.isFinite(frame.moverT) ? frame.moverT : frame.t ?? 0;
    return { ...frame, actors: [...bays, ...(frame.actors || []), ...moverActors(mt)] };
  }

  // ---- emissive: the glowing pixels of the drawn static slices (each later slice covers the glow behind it) and of the
  // movers, drawn over the night veil. The static part is kept while the view's slice list and rect are the same.
  let layer = null, lctx = null, lkey = null, lrect = null, top = null, tctx = null, topOf = -1, cut = [], gen = 0, part = null, pctx = null;
  function drawEmissive(g, list, rect, night, dark, items = [], only = null) {
    if (!(night > 0.5) || !dark) return;
    const k = Math.min(1, (night - 0.5) / 0.3);
    const x0 = Math.floor(rect[0]), y0 = Math.floor(rect[1]), w = Math.ceil(rect[2]) - x0, h = Math.ceil(rect[3]) - y0;
    if (!(w > 0 && h > 0) || w * h > 4096 * 4096) return;
    if (lkey !== list || !lrect || lrect[0] !== x0 || lrect[1] !== y0 || lrect[2] !== w || lrect[3] !== h) {
      lkey = list; lrect = [x0, y0, w, h];
      if (!layer || layer.width !== w || layer.height !== h) { layer = createCanvas(w, h); lctx = layer.getContext('2d'); }
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, w, h);
      lctx.imageSmoothingEnabled = false;
      lctx.setTransform(1, 0, 0, 1, -x0, -y0);
      let any = false, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const it of list) {
        if (!it.img) continue;
        const gl = glows.get(it.img);
        if (!gl && !any) continue;
        // a slice in front covers the glow behind it (only where some glow is drawn already)
        if (any && it.dx < bx1 && it.dx + it.sw > bx0 && it.dy < by1 && it.dy + it.sh > by0) {
          lctx.globalCompositeOperation = 'destination-out';
          lctx.drawImage(it.img, it.sx, it.sy, it.sw, it.sh, it.dx, it.dy, it.sw, it.sh);
        }
        if (gl) {
          lctx.globalCompositeOperation = 'source-over';
          lctx.drawImage(gl, it.sx, it.sy, it.sw, it.sh, it.dx, it.dy, it.sw, it.sh);
          any = true; bx0 = Math.min(bx0, it.dx); by0 = Math.min(by0, it.dy); bx1 = Math.max(bx1, it.dx + it.sw); by1 = Math.max(by1, it.dy + it.sh);
        }
      }
      lctx.globalCompositeOperation = 'source-over';
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      layer.any = any; layer.gen = ++gen;
    }
    // a mover rides in front of the glow round it (its own track): its shape is cut out of a kept copy of the layer;
    // each frame only the rects of last frame's cars are restored and this frame's cut
    const cars = [];
    for (const it of items) if (it?.actor?.kind === 'mover') {
      const f = actorFrame(it.actor, true, false);
      if (!f?.img) continue;
      const p = toScreen(it.x, it.y), at = it.at;
      cars.push({ img: f.img, x: Math.round(at ? at.x : p.sx - f.pivot.x) - x0, y: Math.round(at ? at.y : p.sy - f.pivot.y) - y0 });
    }
    const out = layer.any ? layer : null;
    if (out && only) {
      // a movers-only frame: under its rects only (as rects that do not overlap: the layer is drawn with alpha), each cut
      // on a small scratch canvas, so the kept copy is neither changed nor copied whole
      for (const r of disjoint(only)) {
        const ax = Math.max(x0, r[0]), ay = Math.max(y0, r[1]), bx = Math.min(x0 + w, r[2]), by = Math.min(y0 + h, r[3]), rw = bx - ax, rh = by - ay;
        if (!(rw > 0 && rh > 0)) continue;
        if (!part || part.width < rw || part.height < rh) { part = createCanvas(Math.max(rw, part?.width ?? 0), Math.max(rh, part?.height ?? 0)); pctx = part.getContext('2d'); }
        pctx.globalCompositeOperation = 'copy';
        pctx.drawImage(layer, ax - x0, ay - y0, rw, rh, 0, 0, rw, rh);
        pctx.globalCompositeOperation = 'destination-out';
        for (const c of cars) if (c.x < bx - x0 && c.y < by - y0 && c.x + c.img.width > ax - x0 && c.y + c.img.height > ay - y0) pctx.drawImage(c.img, c.x - (ax - x0), c.y - (ay - y0));
        pctx.globalCompositeOperation = 'source-over';
        g.image(part, 0, 0, rw, rh, ax, ay, rw, rh, k);
      }
    } else if (out) {
      let img = out;
      if (cars.length || cut.length) {
        if (!top || top.width !== w || top.height !== h || topOf !== layer.gen) {
          if (!top || top.width !== w || top.height !== h) { top = createCanvas(w, h); tctx = top.getContext('2d'); }
          tctx.clearRect(0, 0, w, h); tctx.drawImage(layer, 0, 0); topOf = layer.gen; cut = [];
        }
        for (const r of cut) { tctx.clearRect(r[0], r[1], r[2], r[3]); tctx.drawImage(layer, r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3]); }
        cut = [];
        tctx.globalCompositeOperation = 'destination-out';
        for (const c of cars) { tctx.drawImage(c.img, c.x, c.y); cut.push([Math.max(0, c.x), Math.max(0, c.y), c.img.width, c.img.height]); }
        tctx.globalCompositeOperation = 'source-over';
        img = top;
      }
      g.image(img, 0, 0, w, h, x0, y0, w, h, k);
    }
    // the glow of the drawn hulls and cars, where they were drawn (their interpolated place, a hull's bob)
    for (const it of items) {
      const a = it?.actor;
      if (a?.kind !== 'mover' && a?.kind !== 'token') continue;
      const f = actorFrame(a, true, false), gl = f && glows.get(f.img);
      if (!gl) continue;
      // a car where the renderer drew it (it.at: its spot snapped to whole device px)
      const p = toScreen(it.x, it.y), car = a.kind === 'mover' && it.at;
      const dx = car ? it.at.x : Math.round(p.sx - f.pivot.x), dy = car ? it.at.y : Math.round(p.sy - f.pivot.y + (a.kind === 'token' ? Math.round(+a.bob || 0) : 0));
      if (dx > rect[2] || dy > rect[3] || dx + gl.width < rect[0] || dy + gl.height < rect[1]) continue;
      // only: the rects a movers-only frame redraws (the rest of the canvas is clipped away)
      if (only && !only.some(r => dx < r[2] && dy < r[3] && dx + gl.width > r[0] && dy + gl.height > r[1])) continue;
      // a car with a body is drawn per 16-px strip (renderer actorItems, slice.js sliceBody; only its lead strip is in
      // items): each strip's glow, less the slices drawn after that strip
      const parts = a.kind === 'mover' ? sliceBody(a, Math.floor(dx), Math.ceil(dx + gl.width)) : [];
      if (parts.length) {
        for (const q of parts) g.image(coveredGlow(gl, dx, dy, q.key, list, [q.L, q.R]), q.L - dx, 0, q.R - q.L, gl.height, q.L, dy, q.R - q.L, gl.height, k);
      } else g.image(a.kind === 'mover' ? coveredGlow(gl, dx, dy, it.key, list) : gl, 0, 0, gl.width, gl.height, dx, dy, gl.width, gl.height, k);
    }
  }
  /** Rects [x0, y0, x1, y1] grown to whole px and merged until none overlaps another (each overlap: their bounding box). */
  function disjoint(rects) {
    let rs = rects.map(r => [Math.floor(r[0]), Math.floor(r[1]), Math.ceil(r[2]), Math.ceil(r[3])]);
    for (let merged = true; merged;) {
      merged = false;
      for (let i = 0; i < rs.length && !merged; i++) for (let j = i + 1; j < rs.length && !merged; j++) {
        const a = rs[i], b = rs[j];
        if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) {
          rs[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; rs.splice(j, 1); merged = true;
        }
      }
    }
    return rs;
  }
  // A car's glow without the parts that a slice drawn after it (a tower in front) covers: the slices in front of the car
  // in its rect (in clip [L, R]: one strip of a sliced car, against that strip's key) are cut out of a copy, on one kept
  // scratch canvas (it grows to the largest car glow, never per frame).
  let scratch = null, sctx = null;
  // the slices of a static list by 16-px column (kept per list): a car's rect meets a few columns, not the whole view
  const colsOf = new WeakMap();
  function inCols(list, x0, x1) {
    let cols = colsOf.get(list);
    if (!cols) {
      colsOf.set(list, cols = new Map());
      list.forEach((it, i) => { for (let c = Math.floor(it.dx / 16), c1 = Math.floor((it.dx + it.sw - 1) / 16); c <= c1; c++) { let b = cols.get(c); if (!b) cols.set(c, b = []); b.push(i); } });
    }
    const seen = new Set();
    for (let c = Math.floor(x0 / 16), c1 = Math.floor((x1 - 1) / 16); c <= c1; c++) for (const i of cols.get(c) ?? []) seen.add(i);
    return [...seen].sort((a, b) => a - b).map(i => list[i]);
  }
  function coveredGlow(gl, dx, dy, key, list, clip) {
    if (!Number.isFinite(key) || !Array.isArray(list)) return gl;
    const w = gl.width, h = gl.height, x0 = clip ? Math.max(dx, clip[0]) : dx, x1 = clip ? Math.min(dx + w, clip[1]) : dx + w;
    let any = false;
    for (const it of inCols(list, x0, x1)) {
      if (!it.img || !(it.key > key) || it.dx >= x1 || it.dx + it.sw <= x0 || it.dy >= dy + h || it.dy + it.sh <= dy) continue;
      if (!any) {
        if (!scratch || scratch.width < w || scratch.height < h) { scratch = createCanvas(Math.max(w, scratch?.width ?? 0), Math.max(h, scratch?.height ?? 0)); sctx = scratch.getContext('2d'); }
        sctx.globalCompositeOperation = 'source-over';
        sctx.clearRect(0, 0, scratch.width, scratch.height);
        sctx.drawImage(gl, 0, 0);
        sctx.globalCompositeOperation = 'destination-out';
        any = true;
      }
      sctx.drawImage(it.img, it.sx, it.sy, it.sw, it.sh, it.dx - dx, it.dy - dy, it.sw, it.sh);
    }
    if (!any) return gl;
    sctx.globalCompositeOperation = 'source-over';
    return scratch;
  }
  /** Drop the emissive canvases (the renderer's release): the next night frame makes them again. */
  function release() { layer = lctx = top = tctx = scratch = sctx = part = pctx = null; lkey = lrect = null; topOf = -1; cut = []; }

  /** Plain JSON for tools (village.describe): per settlement, its movers (the line or tile path, at most 64 points, in
   *  tiles) and its decor counted by art name. */
  function describe() {
    const r = n => Math.round(n * 10) / 10, out = {};
    const of = name => (out[name] ??= { movers: [], decor: {} });
    for (const m of movers) {
      const name = m.id.slice(6, m.id.lastIndexOf(':')), step = Math.max(1, Math.ceil(m.pts.length / 64));
      of(name).movers.push({ id: m.id.slice(m.id.lastIndexOf(':') + 1), model: m.model, kind: m.line ? (m.closed ? 'loop' : 'shuttle') : 'path',
        cars: m.cars, length: r(m.L), path: m.pts.filter((_, i) => i % step === 0).map(([x, y]) => [r(x), r(y)]) });
    }
    for (const d of decor()) { const o = of(d.project).decor; o[d.kit.name] = (o[d.kit.name] | 0) + 1; }
    return out;
  }
  return { modelOf, raster, decor, describe, frame: actorFrame, withMovers, drawEmissive, release, hasMovers: movers.length > 0 || anyBerthArt };
}

/** What a kit's decor and movers may read of the ground: the terrain class name of a tile, whether it is water or a road,
 *  and whether a static object of the world stands on it. */
function landOf(world) {
  const grid = world?.grid, classes = world?.mod?.terrain?.classes || [];
  const names = [], water = [];
  for (const c of classes) if (c && Number.isInteger(c.code)) { names[c.code] = c.name; water[c.code] = !!c.water; }
  const code = (tx, ty) => { const i = grid?.idx ? grid.idx(tx, ty) : -1; return i < 0 ? -1 : grid.terrain[i]; };
  let used = null;   // tiles under a static object (made on first use)
  const usedSet = () => {
    if (used) return used;
    used = new Set();
    for (const o of world?.objects?.values?.() ?? []) {
      const w = Math.max(1, o.w | 0), h = Math.max(1, o.h | 0);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) used.add(`${(o.tx | 0) + x},${(o.ty | 0) + y}`);
    }
    return used;
  };
  return Object.freeze({
    classAt: (tx, ty) => { const c = code(tx, ty); return c < 0 ? null : names[c] ?? null; },
    water: (tx, ty) => { const c = code(tx, ty); return c < 0 ? true : !!water[c]; },
    road: (tx, ty) => { const i = grid?.idx ? grid.idx(tx, ty) : -1; return i >= 0 && !!grid.road?.[i]; },
    used: (tx, ty) => usedSet().has(`${tx | 0},${ty | 0}`),
  });
}
