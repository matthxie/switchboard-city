import '../../tools/test-support/ensure-mods-index.mjs';
// The separate layout (snapshot `layout: 'apart'`, world/apart.js): placement is deterministic and seeded by the project
// name, an area never moves when another project comes or goes, area sizes follow the homes within their caps, and the
// fantasy world draws one island per project (layout/islands.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSnapshotView } from '../../contract/index.js';
import { toWorldInput, resolveMod } from '../index.js';
import { buildWorld } from '../world/build.js';
import { APART, apartOf, areaSize, areaAt, freeCentre } from '../world/apart.js';
import { near } from '../mod/kit/layout.js';

const NOW = 1_794_500_000_000;
const FANTASY = resolveMod('agentville.fantasy');
const BUCKETS = ['building', 'resting', 'waiting'];
/** A snapshot source: spec = [[project, sessions], ...]. */
function source(spec, layout = 'apart') {
  const agents = spec.flatMap(([p, n]) => Array.from({ length: n }, (_, i) => ({ id: `${p}:${i}`, name: `${p}-${i}`, shortName: `${p}-${i}`, project: p,
    bucket: BUCKETS[i % 3], lastActivityAt: NOW - i * 60_000 })));
  return { now: NOW, agents, projects: spec.map(([name]) => ({ name, prs: [] })), dock: null, ...(layout ? { layout } : {}) };
}
function build(spec, persisted = { seed: 1, blocks: {}, lots: {} }, { mod = FANTASY, layout = 'apart' } = {}) {
  const { input, serverId } = toWorldInput(toSnapshotView(source(spec, layout)), { seed: 1, salt: 'apart' });
  return buildWorld(input, persisted, { mod, now: NOW, seed: 1, serverId });
}
const blocks = w => Object.fromEntries(w.villages.map(v => [v.name, { x: v.block.x, y: v.block.y, w: v.block.w, h: v.block.h }]));
const areas = w => Object.fromEntries(w.villages.map(v => [v.name, v.area]));
const pick = (o, names) => Object.fromEntries(names.map(n => [n, o[n]]));
const THREE = [['ana', 3], ['ben', 5], ['cal', 2]];
const EIGHT = [...THREE, ['dan', 4], ['eve', 1], ['fay', 8], ['gus', 2], ['hal', 6]];

test('apart: every project has an area; areas keep the gap; each block sits inside its own area', () => {
  const w = build(EIGHT), A = apartOf(FANTASY);
  assert.equal(w.villages.length, 8);
  for (const v of w.villages) {
    const a = v.area, b = v.block;
    assert.ok(b.x - a.x >= A.reach[0] - 1 && a.x + a.w - (b.x + b.w) >= A.reach[0] - 1, `${v.name}: block inside its area (x)`);
    assert.ok(b.y - a.y >= A.reach[0] - 1 && a.y + a.h - (b.y + b.h) >= A.reach[0] - 1, `${v.name}: block inside its area (y)`);
    for (const o of w.villages) if (o !== v) assert.ok(!near(v.area, o.area, A.gap), `${v.name} and ${o.name} keep ${A.gap} tiles apart`);
  }
  assert.equal(w.square.w, 0, 'no shared square');
});

test('apart: deterministic, and the input order does not matter', () => {
  assert.deepEqual(blocks(build(EIGHT)), blocks(build(EIGHT)));
  assert.deepEqual(areas(build(EIGHT)), areas(build([...EIGHT].reverse())));
  assert.deepEqual(blocks(build(EIGHT)), blocks(build([...EIGHT].reverse())));
});

test('apart: an area does not move when a project joins or leaves (the store keeps every placement)', () => {
  const P = { seed: 1, blocks: {}, lots: {} };
  const three = areas(build(THREE, P));
  const four = areas(build([...THREE, ['dan', 4]], P));
  assert.deepEqual(pick(four, ['ana', 'ben', 'cal']), three, 'dan joins: ana, ben and cal stay');
  // a newcomer whose name sorts first takes free ground only
  const five = areas(build([['aaa', 6], ...THREE, ['dan', 4]], P));
  assert.deepEqual(pick(five, ['ana', 'ben', 'cal', 'dan']), four, 'aaa joins: nobody else moves');
  // ben leaves: the rest stay; ben's area stays reserved, so ben comes back to it
  const noBen = areas(build([['aaa', 6], ['ana', 3], ['cal', 2], ['dan', 4]], P));
  assert.deepEqual(noBen, pick(five, ['aaa', 'ana', 'cal', 'dan']), 'ben leaves: nobody moves');
  const eve = areas(build([['aaa', 6], ['ana', 3], ['cal', 2], ['dan', 4], ['eve', 3]], P));
  assert.ok(!near(eve.eve, five.ben, APART.gap), 'a newcomer does not take the area a project that left still holds');
  const back = areas(build([['aaa', 6], ...THREE, ['dan', 4], ['eve', 3]], P));
  assert.deepEqual(back.ben, five.ben, 'ben comes back to the same area');
});

test('apart: with a fresh store, projects placed before a newcomer keep their tiles (name order)', () => {
  const three = blocks(build(THREE)), four = blocks(build([...THREE, ['dan', 4]]));
  assert.deepEqual(pick(four, ['ana', 'ben', 'cal']), three);
  const less = blocks(build([['ana', 3], ['ben', 5]]));
  assert.deepEqual(less, pick(three, ['ana', 'ben']), 'cal leaves: ana and ben keep their tiles');
});

test('apart: a project that grows stays centred where it was; the others do not move', () => {
  const P = { seed: 1, blocks: {}, lots: {} };
  const before = build(EIGHT, P);
  const after = build(EIGHT.map(([p, n]) => [p, p === 'eve' ? 12 : n]), P);
  const others = EIGHT.map(([p]) => p).filter(p => p !== 'eve');
  assert.deepEqual(pick(areas(after), others), pick(areas(before), others));
  const c = r => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
  const eve0 = before.villages.find(v => v.name === 'eve'), eve1 = after.villages.find(v => v.name === 'eve');
  assert.ok(eve1.area.w * eve1.area.h > eve0.area.w * eve0.area.h, 'eve has more ground');
  for (const o of after.villages) if (o.name !== 'eve') assert.ok(!near(eve1.area, o.area, APART.gap), `eve keeps the gap to ${o.name}`);
  if (!after.villages.some(o => o.name !== 'eve' && near(areaAt(...c(eve0.block), eve1.block.w, eve1.block.h, eve1.area).area, o.area, APART.gap)))
    assert.deepEqual(c(eve1.block), c(eve0.block), 'eve stays centred where it was');
});

test('apart: area size grows with homes, within the caps', () => {
  const A = APART;
  const s1 = areaSize(16, 18, 1), s12 = areaSize(16, 18, 12), s99 = areaSize(16, 18, 99);
  assert.equal(s1.reach, A.reach[0]);
  assert.ok(s12.reach > s1.reach && s99.reach === A.reach[1], 'reach grows, then stops at its cap');
  assert.ok(s1.w >= A.side[0] && s1.h >= A.side[0], 'small areas get the minimum side');
  const big = areaSize(58, 30, 40);
  assert.ok(big.w <= Math.max(A.side[1], 58 + 2 * A.reach[0]) && big.w >= 58 + 2 * A.reach[0], 'a wide block: the side cap, never less than the block and the least reach');
  assert.ok(areaSize(30, 30, 40).w <= A.side[1], 'the max side cap');
  // through the build: more sessions, more ground
  const g = n => build([['ana', n]]).villages[0].area;
  const [a1, a6, a20] = [g(1), g(6), g(20)];
  assert.ok(a1.w * a1.h <= a6.w * a6.h && a6.w * a6.h < a20.w * a20.h);
  for (const a of [a1, a6, a20]) assert.ok(a.w >= A.side[0] && a.h >= A.side[0] && a.w <= A.side[1] && a.h <= A.side[1], JSON.stringify(a));
});

test('apart: freeCentre is the nearest free centre; ties go by the name', () => {
  const size = { w: 26, h: 26 }, taken = [areaAt(0, 0, 16, 18, size).area];
  const spots = new Set(['ana', 'ben', 'cal', 'dan', 'eve', 'fay', 'gus', 'hal'].map(n => freeCentre(n, 16, 18, size, taken).join(',')));
  assert.ok(spots.size > 1, 'different names pick different sides of the first area');
  for (const n of ['ana', 'ben']) assert.deepEqual(freeCentre(n, 16, 18, size, taken), freeCentre(n, 16, 18, size, taken));
  assert.deepEqual(freeCentre('ana', 16, 18, size, []), [0, 0]);
  assert.throws(() => apartOf({ id: 'x', rules: { layout: { apart: { gap: -1 } } } }), /rules\.layout\.apart/);
});

test('apart: the fantasy world draws one island per project, with sea between and a jetty each', () => {
  const w = build(THREE), g = w.grid, land = new Set();
  const water = new Set(FANTASY.terrain.classes.filter(c => c.water).map(c => c.code));
  for (let y = g.oy; y < g.oy + g.h; y++) for (let x = g.ox; x < g.ox + g.w; x++) if (!water.has(g.get('terrain', x, y))) land.add(`${x},${y}`);
  // 4-way land components: one per project, each inside that project's area
  const seen = new Set(), parts = [];
  for (const k of land) {
    if (seen.has(k)) continue;
    const q = [k], part = []; seen.add(k);
    while (q.length) {
      const t = q.pop(); part.push(t);
      const [x, y] = t.split(',').map(Number);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${x + a},${y + b}`; if (land.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
    }
    parts.push(part);
  }
  assert.equal(parts.length, 3, 'three islands');
  for (const v of w.villages) {
    const part = parts.find(p => p.includes(`${v.block.x},${v.block.y}`));
    assert.ok(part, `${v.name}: its block is on land`);
    assert.ok(part.every(t => { const [x, y] = t.split(',').map(Number); return x >= v.area.x && y >= v.area.y && x < v.area.x + v.area.w && y < v.area.y + v.area.h; }), `${v.name}: its island stays in its area`);
  }
  const jetties = Object.values(w.venues).filter(v => v.kind === 'jetty');
  assert.equal(jetties.length, 3);
  assert.equal(Object.values(w.venues).some(v => v.kind === 'harbour' || v.kind === 'square'), false, 'no shared harbour or square');
  assert.deepEqual(w.lint.filter(l => l.kind === 'layout' || l.kind === 'venue'), []);
});

test('apart: the shared layout is untouched without it (no area, the square stands)', () => {
  const w = build(THREE, undefined, { layout: null });
  assert.ok(w.villages.every(v => !('area' in v)));
  assert.ok(w.square.w > 0);
  assert.ok(Object.values(w.venues).some(v => v.kind === 'harbour'));
});

test('apart: the base world takes the separate layout too (flat land, no hook changes)', () => {
  const w = build(THREE, undefined, { mod: resolveMod('agentville.base') });
  assert.equal(w.villages.length, 3);
  for (const v of w.villages) for (const o of w.villages) if (o !== v) assert.ok(!near(v.area, o.area, APART.gap));
});
