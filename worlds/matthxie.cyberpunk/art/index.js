// The neon-night art kit of this world (engine/mod/kit/art.js): towers in place of houses, props in place of trees and
// farm things, hover barges for pull requests, a seawall on the coast and a monorail round the town. Look only: the
// layout stays agentville.fantasy's. Pure: positions come from the world and the frame time.
import { BUILDINGS } from './buildings/index.js';
import { PROPS as STREET } from './props/index.js';
import { CRAFT } from './craft/index.js';
import { MOVERS, RAIL_Z } from './movers/index.js';

const TOWERS = ['tower-glass', 'tower-block', 'tower-spire', 'tower-stack'];
const CIVIC = 'megatower';

/** Which default model each piece of art stands in for ('' draws nothing). */
export const MODELS = Object.freeze({
  // buildings
  '*': TOWERS, cottage: TOWERS, farmhouse: TOWERS, timber: TOWERS, townhouse: TOWERS, smithy: TOWERS, inn: TOWERS,
  granary: TOWERS, barn: TOWERS, markethall: TOWERS, chapel: 'tower-spire', clocktower: 'tower-spire',
  hall: CIVIC, guildhall: CIVIC, cathedral: CIVIC, palace: CIVIC, manor: CIVIC, windmill: 'mast',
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

/** Look-only extra objects: a seawall on every coast tile of the settlement's area, and the monorail track. */
export function decor(world, village, land) {
  const out = [], a = village?.area ?? village?.block;
  if (!a) return out;
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
    if (land.water(x, y)) continue;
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
  return out;
}

/** One three-car train on the loop. */
export function movers(world, village, land) {
  const path = railLoop(village, land);
  return path.length ? [{ id: 'monorail', model: 'train', path, speed: 1.6, cars: 3, gap: 1, z: RAIL_Z }] : [];
}

// The towers give no ridge anchor: the default look hangs a pennant on every ridge, and a tower has none.
const noRidge = m => ({ ...m, anchors: (p, style) => { const a = m.anchors?.(p, style) || {}; return { door: a.door, windows: a.windows }; } });

export const ART = Object.freeze({
  buildings: Object.fromEntries(Object.entries(BUILDINGS).map(([k, m]) => [k, noRidge(m)])),
  props: { ...STREET, ...MOVERS },
  models: MODELS,
  site: 'site',
  craft: { token: CRAFT.barge, len: CRAFT.barge.len ?? 2 },
  decor, movers,
});
export default ART;
