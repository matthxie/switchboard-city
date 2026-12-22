// The port's vehicles (venues.js tiers 5-7): hand carts on the quay (tier 5), lorries out along the causeway to the wharf
// and the tank farm (tier 6), straddle carriers between the container blocks and the quay gantries and lorries on the
// terminal road (tier 7). Each is a 'cart' actor naming its vehicle (`model`: cart, lorry, straddle; the renderer draws
// them from the engine's props) with a `route` of tile points it runs along, waits at the end, and runs back. Routes keep
// to the port's own paved tiles and lanes (venues.js develop: the lanes between the blocks are kept clear).
// Pure: every random draw is ctx.rand(...) (or the spawn rand). Movement follows the engine rule: set a.path, read a.arrived.
import { harbourGeom } from '../venues.js';

const HARBOUR = 'harbour';
const SPEED = { cart: 0.9, lorry: 1.6, straddle: 1.2 };

/** Routes (lists of [x, y] tile points, float) by tier for a harbour of geometry G. */
export function yardRoutes(G) {
  const { tier, cx, sea, bw, wharf, yard } = G, out = [];
  if (tier < 5 || !bw) return out;
  const q = sea + 1.5;                    // the quay's front row
  if (tier === 5) {
    out.push({ model: 'cart', route: [[cx + 3.5, G.foot - 0.5], [cx + 3.5, q], [cx - 12.5, q]] });
    out.push({ model: 'cart', route: [[cx + 2.5, G.foot - 0.5], [cx + 2.5, q], [cx + 19.5, q]] });
    return out;
  }
  const cw = bw.xw + 0.5;                 // the causeway (the paved west arm)
  if (tier === 6) {
    const road = wharf.y0 + 2.5;          // the wharf road, between the transit sheds and the crane rails
    out.push({ model: 'lorry', route: [[cx + 2.5, q], [cw, q], [cw, road], [bw.tip - 2.5, road]] });
    out.push({ model: 'lorry', route: [[cx - 4.5, q], [cw, q], [cw, yard.y0 + 3.5], [yard.x0 + 0.5, yard.y0 + 3.5]] });
    out.push({ model: 'cart', route: [[cx + 3.5, G.foot - 0.5], [cx + 3.5, q], [cx + 18.5, q]] });
    return out;
  }
  const apron = wharf.y0 + 0.5, lane = yard.x1 - 4.5;   // the terminal road along the back of the gantries; the yard's east lane
  out.push({ model: 'straddle', route: [[lane, yard.y0 + 3.5], [lane, apron], [cx - 10.5, apron]] });
  out.push({ model: 'straddle', route: [[yard.x0 + 3.5, yard.y0 + 7.5], [lane, yard.y0 + 7.5], [lane, apron], [cx - 31.5, apron]] });
  out.push({ model: 'straddle', route: [[yard.x0 + 2.5, yard.y0 + 11.5], [lane, yard.y0 + 11.5], [lane, apron], [cx + 0.5, apron]] });
  out.push({ model: 'straddle', route: [[yard.x0 + 4.5, yard.y0 + 19.5], [yard.x1 + 0.5, yard.y0 + 19.5], [yard.x1 + 0.5, apron], [cx + 9.5, apron]] });
  out.push({ model: 'lorry', route: [[cx + 2.5, q], [cw, q], [cw, apron], [wharf.x0 + 2.5, apron]] });
  out.push({ model: 'lorry', route: [[cx - 6.5, q], [cw, q], [cw, apron], [bw.tip - 3.5, apron]] });
  return out;
}

/** Vehicle specs for every harbour venue of tier 5+; rand(...keys) -> [0,1). */
export function spawnYardVehicles(world, rand) {
  const out = [], d = world?.layoutData?.dock;
  if (!d || !Number.isFinite(d.cx) || !Number.isFinite(d.foot)) return out;
  const r = (...k) => (typeof rand === 'function' ? rand(...k) : 0.5);
  for (const v of Object.values(world?.venues || {})) {
    if (!v || v.kind !== HARBOUR) continue;
    const G = harbourGeom({ cx: d.cx, foot: d.foot, sea: Number.isFinite(d.sea) ? d.sea : d.foot + 1 }, v.level);
    yardRoutes(G).forEach(({ model, route }, i) => {
      const [x, y] = route[0];
      out.push({ id: `yard:${v.id}:${i}`, kind: 'cart', model, venue: v.id, x, y, face: 0, anim: 'idle', gridFree: true,
        speed: SPEED[model], route: route.map(p => [...p]), phase: r(v.id, 'yard', i) });
    });
  }
  return out;
}

const DWELL = [3, 4];   // s at each end: base + up to this much more
function initYard(a, ctx) {
  a.gridFree = true;   // decks over the water: the route is checked when it is made (venues.js lanes), not per step
  a.state = 'wait'; a.back = false; a._t = (a.phase ?? 0) * 6; a.path = undefined;
}
function updateYard(a, dt, ctx) {
  if (a.path) return;
  if (a.state === 'run') { a.state = 'wait'; a.anim = 'idle'; a.back = !a.back; a._t = DWELL[0] + DWELL[1] * (ctx.rand ? ctx.rand(a.id, 'dwell', a.n | 0) : 0.5); return; }
  if ((a._t -= dt) > 0) return;
  const pts = a.back ? [...a.route].reverse() : a.route;
  a.n = (a.n | 0) + 1; a.state = 'run'; a.anim = 'walk';
  a.path = Float32Array.from(pts.slice(1).flat()); a.arrived = false;
}

/** The cart behaviour with the port's vehicles: an actor with a `route` runs it, any other cart keeps its own. */
export function routed(base) {
  return {
    init(a, ctx) { return a.route ? initYard(a, ctx) : base.init?.(a, ctx); },
    update(a, dt, ctx) { return a.route ? updateYard(a, dt, ctx) : base.update(a, dt, ctx); },
  };
}
