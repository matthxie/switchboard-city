import '../../tools/test-support/ensure-mods-index.mjs';
// The separate layout (snapshot `layout: 'apart'`, world/apart.js): placement is deterministic and seeded by the project
// name, an area never moves when another project comes or goes, area sizes follow the homes within their caps, the
// cluster grows round with uneven gaps (no lattice), and the fantasy world draws one island per project with an uneven
// coast, plus islets (decor) in the water between (layout/islands.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSnapshotView } from '../../contract/index.js';
import { toWorldInput, resolveMod } from '../index.js';
import { buildWorld } from '../world/build.js';
import { APART, apartOf, areaSize, areaAt, freeCentre, nearestCentre } from '../world/apart.js';
import { ISLET_SEA } from '../../worlds/agentville.fantasy/layout/islands.js';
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

test('apart: freeCentre takes free ground round the cluster, seeded by the name', () => {
  const size = { w: 30, h: 28 }, taken = [areaAt(0, 0, 20, 18, size).area];
  const names = ['ana', 'ben', 'cal', 'dan', 'eve', 'fay', 'gus', 'hal'];
  const spots = names.map(n => freeCentre(n, 20, 18, size, taken));
  assert.ok(new Set(spots.map(String)).size > 3, 'different names pick different spots round the first area');
  for (const [i, n] of names.entries()) {
    assert.deepEqual(freeCentre(n, 20, 18, size, taken), spots[i], `${n}: the same spot every time`);
    assert.ok(!near(areaAt(...spots[i], 20, 18, size).area, taken[0], APART.gap), `${n}: keeps the gap`);
    assert.ok(Math.hypot(...spots[i]) < 2 * size.w, `${n}: next to the cluster, not far out`);
  }
  assert.deepEqual(freeCentre('ana', 20, 18, size, []), [0, 0]);
  assert.throws(() => apartOf({ id: 'x', rules: { layout: { apart: { gap: -1 } } } }), /rules\.layout\.apart/);
  assert.throws(() => apartOf({ id: 'x', rules: { layout: { apart: { spread: 99 } } } }), /rules\.layout\.apart/);
});

test('apart: a cluster grows round with uneven gaps, not in a line or on a lattice', () => {
  const centre = v => [v.area.x + v.area.w / 2, v.area.y + v.area.h / 2];
  const [a, b, c] = build(THREE).villages.map(centre);
  // three areas: a triangle, not a row (the third is well off the line through the first two)
  const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  assert.ok(cross > 10, `the third area stands ${cross.toFixed(1)} tiles off the line of the first two`);
  // the gaps between neighbouring areas differ
  const w = build(EIGHT), gaps = new Set();
  for (const v of w.villages) for (const o of w.villages) if (v !== o) {
    const gx = Math.max(o.area.x - (v.area.x + v.area.w), v.area.x - (o.area.x + o.area.w));
    const gy = Math.max(o.area.y - (v.area.y + v.area.h), v.area.y - (o.area.y + o.area.h));
    const g = Math.max(gx, gy);
    if (g < apartOf(FANTASY).gap + apartOf(FANTASY).spread + 8) gaps.add(g);   // neighbours: the gap plus at most the spread and a lattice step or two
  }
  assert.ok(gaps.size >= 3, `uneven gaps: ${[...gaps].sort((p, q) => p - q).join(', ')}`);
});

test('apart: the archipelago stays a modest size (grid tiles for 3, 8 and 20 projects)', () => {
  const twenty = [...EIGHT, ['ida', 3], ['jon', 2], ['kim', 7], ['lou', 1], ['max', 4], ['nia', 2], ['oto', 5], ['pia', 3], ['rex', 1], ['sol', 6], ['tia', 2], ['uma', 4]];
  // the open sea (SEA_GAP 40) and the small-town floor (6 lots an island) give 16592, 53590 and 170996 tiles; never much larger
  for (const [spec, max] of [[THREE, 17500], [EIGHT, 56000], [twenty, 175000]]) {
    const g = build(spec).grid;
    assert.ok(g.w * g.h <= max, `${spec.length} projects: ${g.w}x${g.h} tiles (at most ${max})`);
  }
});

/** 4-way land components of a world: [[ 'x,y', ... ], ...]. */
function landParts(w) {
  const g = w.grid, land = new Set();
  const water = new Set(FANTASY.terrain.classes.filter(c => c.water).map(c => c.code));
  for (let y = g.oy; y < g.oy + g.h; y++) for (let x = g.ox; x < g.ox + g.w; x++) if (!water.has(g.get('terrain', x, y))) land.add(`${x},${y}`);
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
  return parts;
}
const xy = t => t.split(',').map(Number);

test('apart: the fantasy world draws one island per project, with sea between and a jetty each', () => {
  const w = build(THREE), parts = landParts(w);
  for (const v of w.villages) {
    const part = parts.find(p => p.includes(`${v.block.x},${v.block.y}`));
    assert.ok(part, `${v.name}: its block is on land`);
    assert.ok(part.every(t => { const [x, y] = xy(t); return x >= v.area.x && y >= v.area.y && x < v.area.x + v.area.w && y < v.area.y + v.area.h; }), `${v.name}: its island stays in its area`);
    assert.ok(w.villages.every(o => o === v || !part.includes(`${o.block.x},${o.block.y}`)), `${v.name}: an island of its own`);
  }
  const jetties = Object.values(w.venues).filter(v => v.kind === 'jetty');
  assert.equal(jetties.length, 3);
  assert.equal(Object.values(w.venues).some(v => v.kind === 'harbour' || v.kind === 'square'), false, 'no shared harbour or square');
  assert.deepEqual(w.lint.filter(l => l.kind === 'layout' || l.kind === 'venue'), []);
});

test('apart: each island has an uneven coast (headlands and bays), not its area\'s rectangle', () => {
  const w = build(EIGHT), parts = landParts(w);
  for (const v of w.villages) {
    const part = new Set(parts.find(p => p.includes(`${v.block.x},${v.block.y}`)));
    // how far the land reaches past the block on each column (south side) and row (east side)
    const south = [], east = [];
    for (let x = v.block.x; x < v.block.x + v.block.w; x++) { let y = v.block.y + v.block.h; while (part.has(`${x},${y}`)) y++; south.push(y); }
    for (let y = v.block.y; y < v.block.y + v.block.h; y++) { let x = v.block.x + v.block.w; while (part.has(`${x},${y}`)) x++; east.push(x); }
    assert.ok(new Set(south).size >= 3 || new Set(east).size >= 3, `${v.name}: the coast varies (south ${[...new Set(south)]}, east ${[...new Set(east)]})`);
    assert.ok(part.size < 0.92 * v.area.w * v.area.h, `${v.name}: the land does not fill its area (${part.size} of ${v.area.w * v.area.h})`);
  }
});

test('apart: islets are small, keep open water to the islands, own nothing, and do not depend on the input order', () => {
  const w = build(EIGHT), parts = landParts(w), blocks = w.villages.map(v => `${v.block.x},${v.block.y}`);
  const islets = parts.filter(p => !blocks.some(b => p.includes(b)));
  assert.ok(islets.length > 0, 'the archipelago has islets');
  const islands = new Set(parts.filter(p => blocks.some(b => p.includes(b))).flat());
  for (const p of islets) {
    assert.ok(p.length <= 25, `an islet of ${p.length} tiles`);
    for (const t of p) {
      const [x, y] = xy(t);
      for (let dy = -ISLET_SEA; dy <= ISLET_SEA; dy++) for (let dx = -ISLET_SEA; dx <= ISLET_SEA; dx++)
        if (Math.abs(dx) + Math.abs(dy) <= ISLET_SEA) assert.ok(!islands.has(`${x + dx},${y + dy}`), `islet tile ${t} keeps water to the islands`);
      for (const o of w.objects.values()) if (o.kind === 'building' || o.kind === 'venue') assert.ok(!(x >= o.tx && x < o.tx + (o.w || 1) && y >= o.ty && y < o.ty + (o.h || 1)), `nothing built on islet tile ${t}`);
    }
  }
  const again = landParts(build([...EIGHT].reverse())).filter(p => !blocks.some(b => p.includes(b))).map(p => p.sort().join(';')).sort();
  assert.deepEqual(again, islets.map(p => [...p].sort().join(';')).sort());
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

test('apart: a saved town placed with a smaller gap spreads out once to the world gap, then stays', () => {
  const tight = { ...FANTASY, rules: { ...FANTASY.rules, layout: { ...FANTASY.rules.layout, apart: { ...FANTASY.rules.layout.apart, gap: 3, spread: 0 } } } };
  const persisted = { seed: 1, blocks: {}, lots: {} };
  build(THREE, persisted, { mod: tight });
  const before = JSON.stringify(Object.fromEntries(Object.entries(persisted.blocks).map(([n, b]) => [n, b.apart])));
  build(THREE, persisted);
  const wide = Object.entries(persisted.blocks).map(([, b]) => b.apart);
  for (let i = 0; i < wide.length; i++) for (let j = i + 1; j < wide.length; j++) {
    const a = wide[i], b = wide[j], d = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));
    assert.ok(d >= FANTASY.rules.layout.apart.gap, `areas ${i} and ${j} are ${d} tiles apart`);
  }
  const after = JSON.stringify(Object.fromEntries(Object.entries(persisted.blocks).map(([n, b]) => [n, b.apart])));
  assert.notEqual(after, before);
  // the arrangement stays: each pair keeps its direction (the spread scales out from the middle)
  const b0 = Object.values(JSON.parse(before)), b1 = Object.values(JSON.parse(after));
  for (let i = 0; i < b0.length; i++) for (let j = i + 1; j < b0.length; j++) {
    const d0 = Math.atan2(b0[j].cy - b0[i].cy, b0[j].cx - b0[i].cx), d1 = Math.atan2(b1[j].cy - b1[i].cy, b1[j].cx - b1[i].cx);
    assert.ok(Math.abs(Math.atan2(Math.sin(d1 - d0), Math.cos(d1 - d0))) < 0.15, `pair ${i}-${j} keeps its direction`);
  }
  build(THREE, persisted);
  assert.equal(JSON.stringify(Object.fromEntries(Object.entries(persisted.blocks).map(([n, b]) => [n, b.apart]))), after, 'stable once spread');
});

test('apart: the small-town floor (minLots) plans a 1-3 session island like a 6-session one; shared layout untouched', () => {
  const noFloor = { ...FANTASY, rules: { ...FANTASY.rules, layout: { ...FANTASY.rules.layout, apart: { ...FANTASY.rules.layout.apart, minLots: 0 } } } };
  assert.equal(apartOf(FANTASY).minLots, 6);
  const one = n => build([['ana', n]]).villages[0], bare = n => build([['ana', n]], undefined, { mod: noFloor }).villages[0];
  const six = bare(6);
  for (const n of [1, 2, 3]) {
    const v = one(n);
    assert.ok(v.block.w >= six.block.w && v.block.h >= six.block.h, `${n} sessions: block ${v.block.w}x${v.block.h}`);
    assert.ok(v.area.w * v.area.h >= six.area.w * six.area.h, `${n} sessions: area ${v.area.w}x${v.area.h}`);
    assert.ok(v.area.w * v.area.h > bare(n).area.w * bare(n).area.h, `${n} sessions: more ground than without the floor`);
  }
  const twelve = [['ana', 12]];
  assert.deepEqual(blocks(build(twelve)), blocks(build(twelve, undefined, { mod: noFloor })), 'above the floor: as before');
  assert.deepEqual(blocks(build(THREE, undefined, { layout: null })), blocks(build(THREE, undefined, { layout: null, mod: noFloor })), 'shared layout: no floor');
});

test('apart: islands saved before the floor keep their centres when they grow to it; a crowded one moves and keeps sea', () => {
  const noFloor = { ...FANTASY, rules: { ...FANTASY.rules, layout: { ...FANTASY.rules.layout, apart: { ...FANTASY.rules.layout.apart, minLots: 0 } } } };
  const c = w => Object.fromEntries(w.villages.map(v => [v.name, [v.area.x + (v.area.w >> 1), v.area.y + (v.area.h >> 1)]]));
  const size = w => Object.fromEntries(w.villages.map(v => [v.name, v.block.w * v.block.h]));
  for (const spec of [[['ana', 1], ['ben', 12]], [['ana', 12], ['ben', 1]]]) {
    const P = { seed: 1, blocks: {}, lots: {} };
    const w0 = build(spec, P, { mod: noFloor }), c0 = c(w0), s0 = size(w0);   // read now: the next build updates the saved blocks
    const w1 = build(spec, P);
    assert.deepEqual(c(w1), c0, `${JSON.stringify(spec)}: no island moves`);
    const small = spec.find(([, n]) => n === 1)[0];
    assert.ok(size(w1)[small] > s0[small], `${small} grew to the floor`);
  }
  // three small islands placed tight: the grown ones that come within half the gap move, and every pair keeps sea
  const P = { seed: 1, blocks: {}, lots: {} };
  build([['ana', 1], ['ben', 2], ['cal', 1]], P, { mod: noFloor });
  const w = build([['ana', 1], ['ben', 2], ['cal', 1]], P);
  for (const v of w.villages) for (const o of w.villages) if (o !== v) assert.ok(!near(v.area, o.area, Math.ceil(apartOf(FANTASY).gap / 2)), `${v.name}-${o.name} keep sea`);
});

test('apart: a grown area that must move takes the nearest free centre, not a new place round the cluster', () => {
  const sea8 = o => ({ ...FANTASY, rules: { ...FANTASY.rules, layout: { ...FANTASY.rules.layout, apart: { ...FANTASY.rules.layout.apart, gap: 8, spread: 3, ...o } } } });
  const spec = [['ana', 1], ['ben', 2], ['cal', 1]], P = { seed: 1, blocks: {}, lots: {} };
  const c = w => Object.fromEntries(w.villages.map(v => [v.name, [v.area.x + (v.area.w >> 1), v.area.y + (v.area.h >> 1)]]));
  const before = c(build(spec, P, { mod: sea8({ minLots: 0 }) })), after = c(build(spec, P, { mod: sea8() }));
  const moved = Object.keys(after).filter(n => after[n].join() !== before[n].join());
  assert.ok(moved.length >= 1, 'this store crowds one island');
  for (const n of moved) {
    const d = Math.hypot(after[n][0] - before[n][0], after[n][1] - before[n][1]);
    assert.ok(d <= 20, `${n} moved ${d.toFixed(1)} tiles (about its growth, not to the far side of the cluster)`);
  }
  assert.deepEqual(nearestCentre(0, 0, 4, 4, { w: 8, h: 8 }, [], 3), [0, 0]);
  const [x, y] = nearestCentre(0, 0, 4, 4, { w: 8, h: 8 }, [{ x: -4, y: -4, w: 8, h: 8 }], 3);
  assert.ok(Math.max(Math.abs(x), Math.abs(y)) <= 12 && (Math.abs(x) >= 11 || Math.abs(y) >= 11), `${x},${y}`);
});
