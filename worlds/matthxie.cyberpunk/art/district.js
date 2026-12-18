// Which building class stands on a lot: the city follows agentville.fantasy's own growth (the settlement tier, its number
// of buildings, the lot rank and the distance to the centre), as the fantasy world grows houses into a town.
//   a few sessions: a neighbourhood (capsule stacks, walk-ups, a mid-rise civic block);
//   about ten: a town (mid-rises in the core, an office tower for the hall);
//   many: a city (office towers in the core, the HQ megatower for the hall, mid-rises round them, low-rise at the edge).
// Industrial models (barn, granary, smithy) become warehouses: they stand at the fringe in the fantasy plan too.

/** The settlement's size class: 0 neighbourhood, 1 town, 2 city. */
export const sizeOf = i => (i.tier >= 2 || i.homes >= 24 ? 2 : i.homes >= 11 ? 1 : 0);
const frac = (h, k) => (((h >>> k) & 1023) / 1023);

/** The class level of a home lot: 0 low (capsule/shanty), 1 walk-up, 2 mid-rise, 3 office. */
export function levelOf(i) {
  const s = sizeOf(i), r = i.rank === 'L' ? 2 : i.rank === 'M' ? 1 : 0;
  let l = s + 0.8 * r + 1.6 * (1 - i.core) - 0.9 + 0.6 * (frac(i.hash, 3) - 0.5);
  if (i.core > 0.85) l = Math.min(l, 1);   // the fringe stays low
  return Math.max(0, Math.min([2, 3, 3][s], Math.floor(l + 0.5)));
}

const OFFICE = ['office', 'office', 'office', 'tower-glass', 'tower-stack'];
/** A home lot's art. */
export function home(i) {
  const l = levelOf(i), h = i.hash;
  if (l >= 3) return OFFICE[(h >>> 7) % OFFICE.length];
  if (l === 2) return (h >>> 7) % 5 === 0 && sizeOf(i) === 2 ? 'tower-block' : 'midrise';
  if (l === 1) return (h >>> 7) % 4 === 0 ? 'capsule' : 'walkup';
  return i.core > 0.7 && (h >>> 7) % 3 === 0 ? 'shanty' : (h >>> 7) % 2 ? 'capsule' : 'walkup';
}
/** The hall (the settlement's first building): its civic block grows with the settlement. */
export const civic = i => ['midrise', 'office', 'hq'][sizeOf(i)];
/** A landmark (chapel, clock tower): a spire in a city, else a mid-rise. */
export const landmark = i => (sizeOf(i) === 2 ? 'tower-spire' : 'midrise');
/** An industrial model (barn, granary, smithy): a warehouse at the fringe, else a home of its place. */
export const industry = i => (i.core >= 0.5 || sizeOf(i) === 0 ? 'warehouse' : home(i));
