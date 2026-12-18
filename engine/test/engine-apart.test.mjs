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
import { APART, apartOf, areaSize, areaAt, freeCentre, coreOf, plotSlots, slotOrder, SLOTS, HOME } from '../world/apart.js';
import { ISLET_SEA } from '../../worlds/agentville.fantasy/layout/islands.js';
import { SEA_GAP, ISLAND_PLOT } from '../../worlds/agentville.fantasy/rules.js';
import { near } from '../mod/kit/layout.js';

const NOW = 1_794_500_000_000;
const FANTASY = resolveMod('agentville.fantasy');
const BUCKETS = ['building', 'resting', 'waiting'];
/** A snapshot source: spec = [[project, sessions], ...]. */
function source(spec, layout = 'apart', places = null) {
  const agents = spec.flatMap(([p, n]) => Array.from({ length: n }, (_, i) => ({ id: `${p}:${i}`, name: `${p}-${i}`, shortName: `${p}-${i}`, project: p,
    bucket: BUCKETS[i % 3], lastActivityAt: NOW - i * 60_000 })));
  return { now: NOW, agents, projects: spec.map(([name]) => ({ name, prs: [] })), dock: null, ...(layout ? { layout } : {}), ...(places ? { places } : {}) };
}
function build(spec, persisted = { seed: 1, blocks: {}, lots: {} }, { mod = FANTASY, layout = 'apart', cityCap = null, places = null } = {}) {
  const { input, serverId } = toWorldInput(toSnapshotView(source(spec, layout, places)), { seed: 1, salt: 'apart' });
  return buildWorld(input, persisted, { mod, now: NOW, seed: 1, serverId, cityCap });
}
/** The fantasy world with other apart options (a world with no plot sizes its areas by the homes). */
const withApart = o => ({ ...FANTASY, rules: { ...FANTASY.rules, layout: { ...FANTASY.rules.layout, apart: { ...FANTASY.rules.layout.apart, ...o } } } });
const NO_PLOT = withApart({ plot: null });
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

test('apart: placements come from the names on show only: two hosts with different stores draw the same archipelago', () => {
  const twenty = [...EIGHT, ['ida', 3], ['jon', 2], ['kim', 7], ['lou', 1], ['max', 4], ['nia', 2], ['oto', 5], ['pia', 3], ['rex', 1], ['sol', 6], ['tia', 2], ['uma', 4]];
  for (const spec of [THREE, EIGHT, twenty]) {
    const fresh = areas(build(spec));
    // another host: a store from an older version (saved areas elsewhere), other projects seen before, and a history
    const other = { seed: 1, blocks: {}, lots: {} };
    build([['zed', 4], ['ana', 9]], other, { mod: NO_PLOT });
    for (const b of Object.values(other.blocks)) b.apart = { ...b.apart, cx: b.apart.cx + 300, cy: b.apart.cy - 200 };
    build([...spec].reverse().slice(0, 2), other);
    assert.deepEqual(areas(build(spec, other)), fresh, `${spec.length} islands: the same areas`);
    assert.deepEqual(areas(build([...spec].reverse(), other)), fresh, `${spec.length} islands: input order does not matter`);
    assert.ok(Object.values(other.blocks).every(b => !('apart' in b)), 'no placement is stored');
  }
});

test('apart: with every island known, a join or a leave never moves another island (20 joins and leaves, random orders)', () => {
  const names = 'ana ben cal dan eve fay gus hal ida jon kim lou max nia oto pia rex sol tia uma'.split(' ');
  const all = areas(build(names.map(p => [p, 2]), undefined, { places: names }));
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  for (let run = 0; run < 3; run++) {
    const order = [...names].sort(() => rnd() - 0.5), on = [];
    for (const p of order) {   // joins
      on.push(p);
      const w = areas(build(on.map(n => [n, 1 + (n.length % 3)]), undefined, { places: names }));
      for (const n of on) assert.deepEqual(w[n], all[n], `${n} stays when ${p} joins (${on.length} on show)`);
    }
    for (const p of [...order].sort(() => rnd() - 0.5).slice(0, 15)) {   // leaves
      on.splice(on.indexOf(p), 1);
      const w = areas(build(on.map(n => [n, 2]), undefined, { places: names }));
      for (const n of on) assert.deepEqual(w[n], all[n], `${n} stays when ${p} leaves`);
    }
  }
  // the coast gap holds between every pair of slots the twenty take
  for (const a of names) for (const b of names) if (a < b) assert.ok(!near(all[a], all[b], SEA_GAP), `${a}-${b} keep ${SEA_GAP} tiles`);
  // a name with no island of its own never takes a known one's slot
  const extra = areas(build([...names.slice(0, 5), ['aaa', 1]].map(p => (Array.isArray(p) ? p : [p, 2])), undefined, { places: names }));
  for (const n of names.slice(0, 5)) assert.deepEqual(extra[n], all[n], `${n} keeps its slot when an unknown name joins`);
});

test('apart: the slot set is the same blue noise every time: gaps of gap to gap + spread, never less, compact round the origin', () => {
  const A = apartOf(FANTASY), { pts, colour } = plotSlots(A);
  assert.equal(pts.length, SLOTS);
  assert.deepEqual(plotSlots({ ...A }).pts, pts, 'deterministic');
  const sep = (a, b) => Math.max(Math.abs(a[0] - b[0]) - A.plot[0], Math.abs(a[1] - b[1]) - A.plot[1]);
  const nearest = pts.map((p, i) => Math.min(...pts.filter((_, j) => j !== i).map(q => sep(p, q))));
  assert.ok(nearest.every(g => g >= A.gap), 'every pair keeps the gap');
  assert.ok(new Set(nearest).size >= 8, `the gaps vary: ${[...new Set(nearest)].sort((a, b) => a - b).slice(0, 12)}`);
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < i; j++) if (sep(pts[i], pts[j]) < A.plot[0]) assert.notEqual(colour[i], colour[j], 'neighbours differ in accent');
  assert.deepEqual(slotOrder('ana', pts), slotOrder('ana', pts));
  assert.ok(slotOrder('ana', pts)[0] < HOME);
});

test('apart: a project that grows keeps its plot; nobody moves', () => {
  const P = { seed: 1, blocks: {}, lots: {} };
  const before = areas(build(EIGHT, P));
  const after = build(EIGHT.map(([p, n]) => [p, p === 'eve' ? 30 : n]), P);
  assert.deepEqual(areas(after), before);
  const eve = after.villages.find(v => v.name === 'eve'), core = coreOf(eve.area, apartOf(FANTASY));
  assert.ok(eve.block.x > core.x && eve.block.y > core.y && eve.block.x + eve.block.w < core.x + core.w && eve.block.y + eve.block.h < core.y + core.h,
    'the grown town and its ring road stand in the core');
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
  // through the build, in a world with no plot: more sessions, more ground
  const g = n => build([['ana', n]], undefined, { mod: NO_PLOT }).villages[0].area;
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
  // the fixed 104x72 plots in their slots give 157080, 298800 and 714000 tiles (homes in the 8 slots nearest the origin)
  for (const [spec, max] of [[THREE, 160000], [EIGHT, 310000], [twenty, 720000]]) {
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

test('apart: without a plot, a saved town placed with a smaller gap spreads out once to the world gap, then stays', () => {
  const tight = withApart({ plot: null, gap: 3, spread: 0 });
  const persisted = { seed: 1, blocks: {}, lots: {} };
  build(THREE, persisted, { mod: tight });
  const before = JSON.stringify(Object.fromEntries(Object.entries(persisted.blocks).map(([n, b]) => [n, b.apart])));
  build(THREE, persisted, { mod: NO_PLOT });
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
  build(THREE, persisted, { mod: NO_PLOT });
  assert.equal(JSON.stringify(Object.fromEntries(Object.entries(persisted.blocks).map(([n, b]) => [n, b.apart]))), after, 'stable once spread');
});

test('apart: an island\'s plot, coast and jetty are the same for 1, 6 and 30 sessions', () => {
  const water = new Set(FANTASY.terrain.classes.filter(c => c.water).map(c => c.code));
  const look = n => {
    const w = build([['ana', n], ['ben', 3], ['cal', 5]]), v = w.villages.find(v => v.name === 'ana'), a = v.area, g = w.grid;
    let land = '';
    for (let y = a.y - 2; y < a.y + a.h + 2; y++) for (let x = a.x - 2; x < a.x + a.w + 2; x++) land += water.has(g.get('terrain', x, y)) ? '.' : '#';
    const jetty = Object.values(w.venues).filter(e => e.kind === 'jetty' && e.owner === 'ana').map(e => JSON.stringify([e.rect, e.anchor]));
    return { area: a, land, jetty, block: v.block.w * v.block.h, centres: w.villages.map(o => [o.name, o.area.x, o.area.y]) };
  };
  const [one, six, thirty] = [1, 6, 30].map(look);
  assert.ok(one.block < six.block && six.block < thirty.block, 'the town grows inside');
  for (const [n, o] of [[6, six], [30, thirty]]) {
    assert.deepEqual(o.area, one.area, `${n} sessions: the same plot`);
    assert.equal(o.land, one.land, `${n} sessions: the same coastline`);
    assert.deepEqual(o.jetty, one.jetty, `${n} sessions: the same jetty`);
    assert.deepEqual(o.centres, one.centres, `${n} sessions: no island moves`);
  }
  assert.deepEqual([one.area.w, one.area.h], [...ISLAND_PLOT]);
});

test('apart: the sea between two coasts is at least SEA_GAP tiles (3, 8 and 20 islands)', () => {
  const twenty = [...EIGHT, ['ida', 3], ['jon', 2], ['kim', 7], ['lou', 1], ['max', 4], ['nia', 2], ['oto', 5], ['pia', 3], ['rex', 1], ['sol', 6], ['tia', 2], ['uma', 4]];
  for (const spec of [THREE, EIGHT, twenty]) {
    const w = build(spec), parts = landParts(w);
    // each island's land and its bounding box; where two boxes come within the gap, the least distance tile to tile
    const isl = w.villages.map(v => parts.find(p => p.includes(`${v.block.x},${v.block.y}`)).map(xy));
    const box = isl.map(ts => ts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]));
    for (let i = 0; i < isl.length; i++) for (let j = i + 1; j < isl.length; j++) {
      const a = box[i], b = box[j], d = Math.max(b[0] - a[2], a[0] - b[2], b[1] - a[3], a[1] - b[3]) - 1;
      if (d >= SEA_GAP) continue;   // the boxes already keep the sea; else check tile by tile
      let m = Infinity;
      for (const [x, y] of isl[i]) for (const [u, v] of isl[j]) m = Math.min(m, Math.max(Math.abs(x - u), Math.abs(y - v)) - 1);
      assert.ok(m >= SEA_GAP, `${spec.length} islands: ${w.villages[i].name}-${w.villages[j].name} have ${m} tiles of sea`);
    }
  }
});

test('apart: a town too big for its plot is clamped with a warning; the plot does not grow', () => {
  const big = [['ana', 140], ['ben', 2]], w = build(big, undefined, { cityCap: 200 });
  const ana = w.villages.find(v => v.name === 'ana'), core = coreOf(ana.area, apartOf(FANTASY));
  assert.deepEqual([ana.area.w, ana.area.h], [...ISLAND_PLOT]);
  assert.ok(ana.block.x > core.x && ana.block.y > core.y && ana.block.x + ana.block.w < core.x + core.w && ana.block.y + ana.block.h < core.y + core.h, 'clamped into the core');
  const warn = w.lint.filter(l => l.code === 'plot-clamp');
  assert.equal(warn.length, 1);
  assert.equal(warn[0].project, 'ana');
  assert.equal(build([['ana', 40], ['ben', 2]]).lint.filter(l => l.code === 'plot-clamp').length, 0, 'the default city cap fits its plot');
  assert.throws(() => apartOf({ id: 'x', rules: { layout: { apart: { plot: [20, 20], fringe: 9 } } } }), /rules\.layout\.apart/);
});
