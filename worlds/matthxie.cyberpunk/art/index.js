// The neon-night art kit of this world (engine/mod/kit/art.js): towers in place of houses, props in place of trees and
// farm things, hover barges for pull requests, a seawall on the coast and an elevated monorail through the town. Look only: the
// layout stays agentville.fantasy's. Pure: positions come from the world and the frame time.
import { BUILDINGS } from './buildings/index.js';
import { PROPS as STREET } from './props/index.js';
import { CRAFT } from './craft/index.js';
import { MOVERS, RAIL_Z } from './movers/index.js';
import { home, civic, landmark, industry } from './district.js';
import { placeOf, terminal, streets, traffic } from './port.js';
import { monorailOf, splineOf } from './monorail.js';
import { GIRDER } from './props/rmg.js';
import { QUAY } from './terminal.js';

const IND = industry;

/** Which default model each piece of art stands in for ('' draws nothing). Homes follow the settlement's growth (district.js). */
export const MODELS = Object.freeze({
  // buildings
  '*': home, cottage: home, farmhouse: home, timber: home, townhouse: home, inn: home, markethall: home,
  smithy: IND, granary: IND, barn: IND, chapel: landmark, clocktower: landmark,
  hall: civic, guildhall: civic, cathedral: civic, palace: 'hq', manor: civic, windmill: 'mast',
  // trees and greens
  tree: 'holotree', sapling: 'holotree', pine: 'antenna', bush: 'vent', hedge: 'barrier', rock: 'cargo',
  // street and farm props
  lamp: 'streetlamp', lamppost: 'streetlamp', banner: 'neonsign', signpost: 'neonsign', laundry: 'neonsign',
  noticeboard: 'billboard', scarecrow: 'billboard', statue: 'billboard', maypole: 'billboard', fountain: 'billboard',
  well: 'kiosk', stall: 'kiosk', haystack: 'kiosk', hay: 'kiosk',
  beehive: 'vent', trough: 'vent', woodpile: 'cargo', barrel: 'cargo', crate: 'cargo', crates: 'cargo', cart: 'cargo',
  fence: 'barrier', railing: 'barrier',
  flowers: 'floorglow', flowerbox: 'floorglow', clover: 'floorglow', sunflower: 'floorglow', crops: 'floorglow',
  pier: 'pad', skiff: '', bollard: '',
});

const N = 1, E = 2, S = 4, W = 8;
const key = (x, y) => `${x},${y}`;

// What the elevated beam may not pass over: a building, or a prop whose art here rises into the beam (a mast, a sign).
const BEAM_UNDER = RAIL_Z - 6;
const tallMemo = new WeakMap();
function tallOf(world) {
  let set = tallMemo.get(world);
  if (set) return set;
  set = new Set();
  const height = new Map();
  for (const o of world?.objects?.values?.() ?? []) {
    let tall = o.kind === 'building';
    if (!tall && o.kind === 'prop') {
      const n = MODELS[o.model];
      if (n === undefined) tall = true;   // drawn with the default art: keep clear of it
      else if (typeof n === 'string' && n) {
        if (!height.has(n)) { const m = STREET[n] ?? MOVERS[n]; height.set(n, m ? -m.extent({ v: 0 }, null)[1] - 2 : Infinity); }
        tall = height.get(n) > BEAM_UNDER;
      }
    }
    if (!tall) continue;
    for (let j = 0; j < Math.max(1, o.h | 0); j++) for (let i = 0; i < Math.max(1, o.w | 0); i++) set.add(key((o.tx | 0) + i, (o.ty | 0) + j));
  }
  tallMemo.set(world, set);
  return set;
}
const lineOf = (world, village, land) => monorailOf(world, village, land, { tall: (x, y) => tallOf(world).has(key(x, y)) });

/** Look-only extra objects: the harbour terminal (terminal.js), a seawall on the rest of the coast (on an island: its
 *  harbour front only), the elevated monorail with its stations and the freight spur into the terminal (monorail.js),
 *  and street lamps and neon (port.js). */
export function decor(world, village, land) {
  const out = [], a = village?.area ?? village?.block;
  if (!a) return out;
  const place = placeOf(world, village), taken = new Set();
  const port = terminal(world, village, land, place, taken);
  out.push(...port.out);
  const wet = (x, y) => land.water(x, y) && !port.built?.has(key(x, y));   // the quay built out over the water is land here
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
    if (wet(x, y) || port.quay.has(key(x, y)) || port.built?.has(key(x, y))) continue;
    // on an island the seawall stands only on the harbour front by the jetty; the rest of its coast is painted riprap
    if (village.area && land.classAt(x, y) !== 'harbour-front') continue;
    const m = (wet(x, y - 1) ? N : 0) | (wet(x + 1, y) ? E : 0) | (wet(x, y + 1) ? S : 0) | (wet(x - 1, y) ? W : 0);
    if (m) out.push({ model: 'seawall', tx: x, ty: y, v: m | (((x * 7 + y * 13) & 1) << 5), z: 2, floor: true });
  }
  const line = lineOf(world, village, land);
  if (line) {
    for (const p of line.pieces) out.push({ model: 'rail', tx: p.tx, ty: p.ty, v: p.v, z: RAIL_Z + 4 });
    for (const p of line.pylons) out.push({ model: 'pylon', tx: p.tx, ty: p.ty, v: p.v, z: RAIL_Z });
    for (const s of line.stations) out.push({ model: 'station', tx: s.tx, ty: s.ty, w: s.w, h: s.h, dir: s.dir, v: s.v, z: RAIL_Z + 2 });
    for (const k of line.taken) taken.add(k);
  }
  out.push(...streets(world, village, land, place, taken));
  return out;
}

/** A three-car train round the line, a two-car shuttle on the spur to the port, the terminal's straddle carriers (yard to
 *  quay), yard gantry trolleys and a truck through the gate (terminal.js), and hover cars along the longest straight
 *  roads. A few cars in all: each is a cached frame per heading, placed by the frame time. */
export function movers(world, village, land) {
  const line = lineOf(world, village, land), out = [];
  const plan = terminal(world, village, land, placeOf(world, village), new Set()).plan;
  if (plan) {
    plan.carriers.forEach((pts, i) => out.push({ id: `carrier${i}`, model: 'carrier', line: pts, shuttle: true, dwell: 3, speed: 1.1, cars: 1, z: 0, heads: 4, bank: false, phase: i * 4.7 }));
    plan.trolleys.forEach((pts, i) => out.push({ id: `trolley${i}`, model: 'trolley', line: pts, shuttle: true, dwell: 2.5, speed: 0.7, cars: 1, z: GIRDER, heads: 4, bank: false, phase: i * 3.1 }));
    if (plan.truck) out.push({ id: 'truck', model: 'truck', path: [...plan.truck, ...plan.truck.slice(1, -1).reverse()], speed: 1.6, cars: 1, z: 0, phase: 2 });
  }
  if (line) {
    // it halts at each loop station (splineOf: 8 points a tile, so the edge between tiles i and i + 1 is point 8 (i + 1))
    const N = line.loop.length * 8, stops = (line.stops ?? []).map(i => (8 * (i + 1)) % N);
    out.push({ id: 'monorail', model: 'train', line: splineOf(line.loop, true), closed: true, stops, dwell: 3, speed: 1.6, cars: 3, gap: 1.05, z: RAIL_Z, heads: 32 });
    // the shuttle keeps off the junction tile, so it never meets the train on the line
    if (line.spur && line.spur.length >= 4) out.push({ id: 'shuttle', model: 'train', line: splineOf(line.spur.slice(1), false), shuttle: true, dwell: 4, speed: 1.4, cars: 2, gap: 1.05, z: RAIL_Z, heads: 32 });
  }
  out.push(...traffic(village, land, placeOf(world, village)));
  return out;
}

// The towers give no ridge anchor: the default look hangs a pennant on every ridge, and a tower has none.
const noRidge = m => ({ ...m, anchors: (p, style) => { const a = m.anchors?.(p, style) || {}; return { door: a.door, windows: a.windows }; } });

export const ART = Object.freeze({
  buildings: Object.fromEntries(Object.entries(BUILDINGS).map(([k, m]) => [k, noRidge(m)])),
  props: { ...STREET, ...MOVERS },
  models: MODELS,
  site: 'site',
  // quay: the jetty's hulls moor in rows of bays along the island's edge (engine/world/quay.js), not at anchor out at sea
  craft: { token: CRAFT.barge, len: CRAFT.barge.len ?? 2, berth: STREET.bay, quay: QUAY },
  decor, movers,
});
export default ART;
