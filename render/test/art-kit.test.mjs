// The renderer side of the art kit (render/art-kit.js): off by default, look only, movers deterministic in the frame time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../../engine/index.js';
import { createArtKit } from '../art-kit.js';
import { buildWorldFor } from '../../tools/test-support/plugin-harness.mjs';

test('createArtKit: null for a world without art; models, decor and movers for one with art, deterministic in t', async () => {
  const fw = await buildWorldFor('citydemo', 'agentville.fantasy');
  assert.equal(createArtKit({ world: fw, mod: fw.mod, resolve: resolveMod }), null);
  const cw = await buildWorldFor('citydemo', 'matthxie.cyberpunk');
  const k = createArtKit({ world: cw, mod: cw.mod, resolve: resolveMod });
  const house = [...cw.objects.values()].find(o => o.kind === 'building' && o.data?.owner === 'house');
  assert.match(k.modelOf(house), /^kit:matthxie\.cyberpunk\//);
  const d1 = k.decor(), d2 = createArtKit({ world: cw, mod: cw.mod, resolve: resolveMod }).decor();
  assert.ok(d1.length > 0);
  assert.deepEqual(d1.map(o => [o.id, o.model, o.tx, o.ty, o.variant]), d2.map(o => [o.id, o.model, o.tx, o.ty, o.variant]));
  for (const o of d1) assert.ok(!cw.objects.has(o.id), 'decor is not in the world: look only');
  if (k.hasMovers) {
    const at = t => k.withMovers({ t, actors: [] }).actors.map(a => [a.id, a.x, a.y, a.face]);
    assert.deepEqual(at(12.5), at(12.5));
    assert.notDeepEqual(at(12.5), at(13.5));
  }
});

test('createArtKit: buildings drawn with a different look never share a sprite model key', async () => {
  const cw = await buildWorldFor('citydemo', 'matthxie.cyberpunk');
  const k = createArtKit({ world: cw, mod: cw.mod, resolve: resolveMod });
  const houses = [...cw.objects.values()].filter(o => o.kind === 'building');
  // the per-object salt the raster adds to the variant is in the key: equal keys only for equal salts
  const keys = new Set(houses.map(o => k.modelOf(o)));
  assert.ok(keys.size > new Set(houses.map(o => k.modelOf(o).replace(/~\d+/, ''))).size);
});


test('createArtKit: a models entry may be a function of the object (growth, rank, distance to the centre)', async () => {
  const cw = await buildWorldFor('citydemo', 'matthxie.cyberpunk');
  const seen = [];
  const art = { ...cw.mod.art, models: { '*': i => { seen.push(i); return i.core < 0.5 ? 'office' : 'walkup'; } } };
  const k = createArtKit({ world: cw, mod: { ...cw.mod, art }, resolve: () => null });
  const houses = [...cw.objects.values()].filter(o => o.kind === 'building' && o.data?.owner === 'house');
  const names = houses.map(o => k.modelOf(o).split('/')[1].split('~')[0]);
  assert.ok(names.includes('office') && names.includes('walkup'), 'core and fringe draw differently');
  for (const i of seen) {
    assert.ok(i.core >= 0 && i.core <= 1 && Number.isInteger(i.tier) && Number.isInteger(i.homes));
    assert.ok(i.rank === null || ['L', 'M', 'S'].includes(i.rank));
  }
});

test('createArtKit: craft.berth draws one bay per held berth, numbered in the venue order, none without ships', async () => {
  const cw = await buildWorldFor('citydemo', 'matthxie.cyberpunk');
  const k = createArtKit({ world: cw, mod: cw.mod, resolve: resolveMod });
  const ven = Object.values(cw.venues)[0];
  assert.ok(ven && ven.berths.length >= 2);
  const [b0, b1] = ven.berths;
  const bays = f => k.withMovers({ t: 0, actors: [], berths: f }).actors.filter(a => a.berthArt);
  assert.equal(bays({}).length, 0);
  const two = bays({ p2: { venue: ven.id, berth: b1.id, tx: b1.tx, ty: b1.ty, face: b1.face }, p1: { venue: ven.id, berth: b0.id, tx: b0.tx, ty: b0.ty, face: b0.face } });
  assert.deepEqual(two.map(a => [a.n, a.x]), [[1, b0.tx + 0.5], [2, b1.tx + 0.5]]);
});

test('createArtKit: a bay is one keel long and centred on the hull, for x and y facings', async () => {
  const { setCanvasFactory } = await import('../art/raster.js');
  const { toScreen } = await import('../../engine/core/coords.js');
  const { mooring } = await import('../../worlds/agentville.fantasy/ambient/ship.js');
  const blank = (w, h) => ({ width: w, height: h, getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) }) });
  setCanvasFactory(blank);
  try {
    // a bay module that remembers where its own (0, 0) went in the image and how long it was asked to be
    let seen = null;
    const bay = { name: 'bay', extent: () => [-40, -40, 40, 40], draw: (g, p, fx, fy) => { seen = { fx, fy, p }; } };
    const view = (x, y) => [x - y, (x + y) / 2];   // art px (16 a tile) to screen px
    for (const len of [2, 3]) for (const face of [0, 1, 2, 3]) {
      const world = { villages: [{ name: 'a', area: { x: 0, y: 0, w: 20, h: 20 } }], venues: { v: { id: 'v', owner: 'a', berths: [{ id: 'q0.0', tx: 5, ty: 7, face }] } } };
      const k = createArtKit({ world, mod: { art: { owner: 't', craft: { berth: bay, len } } }, resolve: () => null });
      const [b] = k.withMovers({ t: 0, actors: [], berths: { p: { venue: 'v', berth: 'q0.0', tx: 5, ty: 7, face } } }).actors;
      const f = k.frame(b, false, false);
      const dir = face & 1 ? 'y' : 'x';
      assert.equal(seen.p.dir, dir); assert.equal(seen.p.len, len);
      // the image is drawn at round(screen(actor) - pivot); the bay's middle in art px is (len * 8 along, 8 across)
      const at = toScreen(b.x, b.y), ox = Math.round(at.sx - f.pivot.x), oy = Math.round(at.sy - f.pivot.y);
      const [mx, my] = dir === 'y' ? view(8, len * 8) : view(len * 8, 8);
      const hull = toScreen(...Object.values(mooring({ tx: 5, ty: 7, berth: 'q0.0', berthFace: face })));
      assert.deepEqual([ox + seen.fx + mx, oy + seen.fy + my], [hull.sx, hull.sy], `len ${len}, face ${face}`);
    }
  } finally { setCanvasFactory(null); }
});

test('createArtKit: line movers run arc-length on a closed line or there and back, with more headings; tile paths keep 4', () => {
  const dot = { name: 'dot', extent: () => [-2, -2, 2, 2], draw() {} };
  const ring = Array.from({ length: 64 }, (_, i) => [5 + 3 * Math.cos((i / 64) * 2 * Math.PI), 5 + 3 * Math.sin((i / 64) * 2 * Math.PI)]);
  const art = { owner: 'x', props: { dot }, movers: () => [
    { id: 'ring', model: 'dot', line: ring, speed: 2, cars: 3, gap: 1, z: 30, heads: 16 },
    { id: 'shuttle', model: 'dot', line: [[1.5, 1.5], [6.5, 1.5]], shuttle: true, dwell: 2, speed: 1, cars: 2, gap: 1 },
    { id: 'old', model: 'dot', path: [[0, 0], [3, 0], [3, 3], [0, 3]], speed: 1 },
  ] };
  const world = { villages: [{ name: 'v', block: { x: 0, y: 0, w: 10, h: 10 } }], objects: new Map(), grid: null, mod: { art } };
  const k = createArtKit({ world, mod: { art }, resolve: () => null });
  const at = t => Object.fromEntries(k.withMovers({ t, actors: [] }).actors.map(a => [a.id.split(':').slice(2).join(':'), a]));
  const r = (a, t) => Math.hypot(a.x - 5, a.y - 5);
  let prev = at(0);
  for (let t = 0.02; t < 30; t += 0.02) {
    const cur = at(t);
    for (const [id, a] of Object.entries(cur)) {
      const p = prev[id];
      assert.ok(Math.hypot(a.x - p.x, a.y - p.y) < 0.1, `${id} is continuous at t=${t}`);
      if (id.startsWith('ring')) { assert.ok(Math.abs(r(a) - 3) < 0.05); assert.equal(a.heads, 16); assert.ok(a.head >= 0 && a.head < 16); }
      if (id.startsWith('shuttle')) assert.ok(a.y === 1.5 && a.x >= 1.5 - 1e-9 && a.x <= 6.5 + 1e-9, 'the shuttle stays on its line');
      if (id.startsWith('old')) { assert.equal(a.heads, undefined, 'a tile path mover keeps the 4 headings'); assert.ok([0, 1, 2, 3].includes(a.face)); }
    }
    prev = cur;
  }
  // the ring runs at its speed: 2 tiles a second along the arc
  const a0 = at(1)['ring:0'], a1 = at(1.25)['ring:0'];
  assert.ok(Math.abs(Math.hypot(a1.x - a0.x, a1.y - a0.y) - 0.5) < 0.02);
  // the shuttle reaches both ends, dwells, and turns round (its front car faces the way it runs)
  const lo = [], hi = []; for (let t = 0; t < 12; t += 0.1) { lo.push(at(t)['shuttle:1'].x); hi.push(at(t)['shuttle:0'].x); }
  assert.ok(Math.min(...lo) < 1.6 && Math.max(...hi) > 6.4);
  assert.equal(at(1)['shuttle:0'].car, 0); assert.equal(at(7)['shuttle:0'].car, 2);
  assert.deepEqual(at(3.3), at(3.3), 'a pure function of t');
});

test('createArtKit: describe() lists each settlement movers (kind, length, path in tiles) as plain JSON', () => {
  const dot = { name: 'dot', extent: () => [-2, -2, 2, 2], draw() {} };
  const ring = Array.from({ length: 200 }, (_, i) => [5 + 3 * Math.cos((i / 200) * 2 * Math.PI), 5 + 3 * Math.sin((i / 200) * 2 * Math.PI)]);
  const art = { owner: 'x', props: { dot }, movers: () => [
    { id: 'ring', model: 'dot', line: ring, speed: 2 },
    { id: 'shuttle', model: 'dot', line: [[1.5, 1.5], [6.5, 1.5]], shuttle: true },
    { id: 'old', model: 'dot', path: [[0, 0], [3, 0], [3, 3], [0, 3]] },
  ] };
  const world = { villages: [{ name: 'v', block: { x: 0, y: 0, w: 10, h: 10 } }], objects: new Map(), grid: null, mod: { art } };
  const d = createArtKit({ world, mod: { art }, resolve: () => null }).describe();
  const m = Object.fromEntries(d.v.movers.map(x => [x.id, x]));
  assert.deepEqual(Object.keys(m), ['ring', 'shuttle', 'old']);
  assert.deepEqual([m.ring.kind, m.shuttle.kind, m.old.kind], ['loop', 'shuttle', 'path']);
  assert.ok(m.ring.path.length <= 64 && Math.abs(m.ring.length - 2 * Math.PI * 3) < 0.1);
  assert.equal(m.shuttle.length, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d);
});

test('createArtKit: a loop train with stops halts with its middle on each stop, then pulls away and brakes smoothly', () => {
  const dot = { name: 'dot', extent: () => [-2, -2, 2, 2], draw() {} };
  // a square loop 40 tiles round, 8 points a side
  const sq = [];
  for (let i = 0; i < 8; i++) sq.push([1 + (10 * i) / 8, 1]);
  for (let i = 0; i < 8; i++) sq.push([11, 1 + (10 * i) / 8]);
  for (let i = 0; i < 8; i++) sq.push([11 - (10 * i) / 8, 11]);
  for (let i = 0; i < 8; i++) sq.push([1, 11 - (10 * i) / 8]);
  const art = { owner: 'x', props: { dot }, movers: () => [{ id: 'ring', model: 'dot', line: sq, stops: [4, 20], dwell: 3, speed: 2, cars: 3, gap: 1 }] };
  const world = { villages: [{ name: 'v', block: { x: 0, y: 0, w: 12, h: 12 } }], objects: new Map(), grid: null, mod: { art } };
  const k = createArtKit({ world, mod: { art }, resolve: () => null });
  const mid = t => k.withMovers({ t, actors: [] }).actors.find(a => a.id.endsWith(':ring:1'));
  // the train starts at its first stop: its middle car on stop 4 (6, 1), still for the dwell
  for (const t of [0, 1, 2.9]) { const a = mid(t); assert.ok(Math.hypot(a.x - 6, a.y - 1) < 1e-9, `at the stop at t=${t}`); }
  // speeds along the run: from rest, up to the line speed with no jump, then down to rest at the next stop
  const dt = 0.02, v = [];
  for (let t = 3; t < 3 + 21; t += dt) { const a = mid(t), b = mid(t + dt); v.push(Math.hypot(b.x - a.x, b.y - a.y) / dt); }
  assert.ok(v[0] < 0.05, 'it pulls away from rest');
  assert.ok(Math.max(...v) <= 2 + 1e-6 && v.some(x => x > 1.99), 'it runs at its speed between stops');
  for (let i = 1; i < v.length; i++) if (Math.abs(v[i] - v[i - 1]) > 0.1) {
    // a corner of the square turns the chord, not the speed: only away from a corner may the speed step
    const a = mid(3 + i * dt);
    assert.ok([[1, 1], [11, 1], [11, 11], [1, 11]].some(([x, y]) => Math.hypot(a.x - x, a.y - y) < 0.2), `a speed jump at t=${(3 + i * dt).toFixed(2)}`);
  }
  // the leg of 20 tiles: 2 tiles up, 16 at speed, 2 down (each ramp 2 s at half the speed on average)
  const T = 3 + 8 + 4;
  const a = mid(T + 0.01);
  assert.ok(Math.hypot(a.x - 6, a.y - 11) < 1e-6, `at the far stop (6, 11) after its leg, not ${a.x},${a.y}`);
  assert.deepEqual(mid(T + 1), mid(T + 2), 'it dwells there');
  assert.deepEqual(mid(7.3), mid(7.3), 'a pure function of t');
});
