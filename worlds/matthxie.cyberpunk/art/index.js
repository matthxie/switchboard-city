// The neon-night art kit of this world (engine/mod/kit/art.js): towers in place of houses, props in place of trees and
// farm things, hover barges for pull requests, a seawall on the coast and a monorail round the town. Look only: the
// layout stays agentville.fantasy's. Pure: positions come from the world and the frame time.
import { BUILDINGS } from './buildings/index.js';
import { PROPS as STREET } from './props/index.js';
import { CRAFT } from './craft/index.js';
import { MOVERS, RAIL_Z } from './movers/index.js';
import { home, civic, landmark, industry } from './district.js';
import { placeOf, terminal, streets, traffic } from './port.js';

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

const N = 1, E = 2, S = 4, W = 8, PILLAR = 16;

/** The tiles of the monorail loop round a settlement's block, clockwise from the north corner. It is elevated, so it
 *  may cross a creek; [] when the loop would leave the ground the world knows. */
export function railLoop(village, land, out = 2) {
  const b = village?.block;
  if (!b) return [];
  const x0 = b.x - out, y0 = b.y - out, x1 = b.x + b.w + out - 1, y1 = b.y + b.h + out - 1;
  const path = [];
  for (let x = x0; x < x1; x++) path.push([x, y0]);
  for (let y = y0; y < y1; y++) path.push([x1, y]);
  for (let x = x1; x > x0; x--) path.push([x, y1]);
  for (let y = y1; y > y0; y--) path.push([x0, y]);
  return path.some(([x, y]) => land.classAt(x, y) == null) ? [] : path;
}

/** Look-only extra objects: the harbour terminal, a seawall on the rest of the coast, the monorail with a station near the
 *  core, and street lamps and neon (port.js). */
export function decor(world, village, land) {
  const out = [], a = village?.area ?? village?.block;
  if (!a) return out;
  const place = placeOf(world, village), taken = new Set();
  const port = terminal(world, village, land, place, taken);
  out.push(...port.out);
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
    if (land.water(x, y) || port.quay.has(`${x},${y}`)) continue;
    const m = (land.water(x, y - 1) ? N : 0) | (land.water(x + 1, y) ? E : 0) | (land.water(x, y + 1) ? S : 0) | (land.water(x - 1, y) ? W : 0);
    if (m) out.push({ model: 'seawall', tx: x, ty: y, v: m | (((x * 7 + y * 13) & 1) << 5), z: 2, floor: true });
  }
  const loop = railLoop(village, land);
  loop.forEach(([x, y], i) => {
    const prev = loop[(i + loop.length - 1) % loop.length], next = loop[(i + 1) % loop.length];
    let v = 0;
    for (const [px, py] of [prev, next]) v |= py < y ? N : px > x ? E : py > y ? S : W;
    out.push({ model: 'rail', tx: x, ty: y, v: v | (i % 3 === 0 && !land.water(x, y) ? PILLAR : 0), z: RAIL_Z + 4 });
  });
  if (loop.length) {
    // the station: on the north side of the loop, at the column nearest the centre
    const y0 = loop[0][1], x = Math.round(place.cx) - 1;
    out.push({ model: 'station', tx: x, ty: y0, w: 2, h: 2, dir: 'x', v: 0, z: RAIL_Z + 2 });
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) taken.add(`${x + i},${y0 + j}`);
  }
  out.push(...streets(world, village, land, place, taken));
  return out;
}

/** A three-car train on the loop, and hover cars along the longest straight roads. */
export function movers(world, village, land) {
  const path = railLoop(village, land), out = [];
  if (path.length) out.push({ id: 'monorail', model: 'train', path, speed: 1.6, cars: 3, gap: 1, z: RAIL_Z });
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
  craft: { token: CRAFT.barge, len: CRAFT.barge.len ?? 2, berth: STREET.bay, quay: { kinds: ['jetty'], reach: 12, pitch: 2, rows: 3 } },
  decor, movers,
});
export default ART;
