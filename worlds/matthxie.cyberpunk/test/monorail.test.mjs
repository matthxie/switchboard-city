// The monorail (art/monorail.js): a deterministic route over free tiles, 2-4 stations, a smooth line, and trains whose
// depth order against the towers matches their footprints. Look only: the decor never changes the layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveMod, toWorldInput } from '../../../engine/index.js';
import { buildWorld } from '../../../engine/world/build.js';
import { createArtKit } from '../../../render/art-kit.js';
import { sortKey, LAYER } from '../../../render/depth.js';
import { blockStripDepth, sliceBody } from '../../../render/slice.js';
import { buildWorldFor } from '../../../tools/test-support/plugin-harness.mjs';
import { DIRS, END, PYLON, splineOf } from '../art/monorail.js';
import { curveOf } from '../art/movers/rail.js';

const ID = 'matthxie.cyberpunk';
/** A Switchboard island fixture with one engineer's island in this world (30 sessions: a city). */
async function islandCity(n = 30) {
  const adapters = (await import('../../../adapters/index.js')).default;
  const data = JSON.parse(fs.readFileSync(new URL('../../../adapters/switchboard/fixtures/islands/islands-3.json', import.meta.url), 'utf8'));
  const base = data.sessions[0], st = ['working', 'idle', 'needs_human'];
  data.sessions = Array.from({ length: n }, (_, i) => ({ ...base, handle: `ana-s${i}`, branch: `work/s${i}`, repo: `demo/ana${i % 4}`, status: st[i % 3] }));
  data.worlds = { ana: ID };
  const view = adapters.switchboard.toSnapshot(data, { now: data.now, islands: true });
  const mod = resolveMod('agentville.fantasy');
  const { input } = toWorldInput(view, { seed: 1, salt: '0123456789abcdef0123456789abcdef' });
  return { world: buildWorld(input, { v: 1, seed: 1, blocks: {}, lots: {} }, { mod, now: data.now, seed: 1 }), mod };
}
const kitOf = ({ world, mod }) => createArtKit({ world, mod, resolve: resolveMod });
const cases = async () => [['island city', await islandCity()], ['citydemo', await (async () => { const w = await buildWorldFor('citydemo', ID); return { world: w, mod: w.mod }; })()]];
const rails = d => d.filter(o => o.kit.name === 'rail');
/** The key of a car's piece in 16-px strip s, as the renderer slices it (actorItems: slice.js sliceBody). */
const stripKey = (a, s) => sliceBody(a, 16 * s, 16 * s + 16)[0].key;

test('monorail: the route is deterministic and seeded by the settlement only', async () => {
  const c = await islandCity();
  const sig = k => k.decor().filter(o => ['rail', 'station', 'pylon'].includes(o.kit.name)).map(o => [o.kit.name, o.tx, o.ty, o.variant]);
  const a = sig(kitOf(c)), b = sig(kitOf(await islandCity()));
  assert.ok(rails(kitOf(c).decor()).length > 20, 'a line is laid');
  assert.deepEqual(a, b);
});

test('monorail: no track, pylon or station over a building or a tall prop, and pylons stand on clear ground', async () => {
  for (const [name, c] of await cases()) {
    const d = kitOf(c).decor(), occ = new Map();
    for (const o of c.world.objects.values()) for (let j = 0; j < Math.max(1, o.h | 0); j++) for (let i = 0; i < Math.max(1, o.w | 0); i++) occ.set(`${o.tx + i},${o.ty + j}`, o);
    const g = c.world.grid, road = (x, y) => { const i = g.idx(x, y); return i >= 0 && !!g.road[i]; };
    const line = d.filter(o => ['rail', 'station', 'pylon'].includes(o.kit.name));
    if (name === 'island city') assert.ok(line.length > 0, `${name}: a monorail`);
    for (const o of line) for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) {
      const at = occ.get(`${o.tx + i},${o.ty + j}`);
      assert.ok(!at || at.kind !== 'building', `${name}: ${o.kit.name} at ${o.tx + i},${o.ty + j} over building ${at?.id}`);
    }
    for (const o of d.filter(o => o.kit.name === 'pylon' || (o.kit.name === 'rail' && o.variant & PYLON))) {
      assert.ok(!occ.has(`${o.tx},${o.ty}`) && !road(o.tx, o.ty), `${name}: pylon at ${o.tx},${o.ty} on clear ground`);
    }
    // a diagonal step passes the corner of two tiles: neither holds a building
    for (const o of rails(d)) for (const k of [o.variant & 15, (o.variant >> 4) & 15]) {
      if (k === END || !(k & 1)) continue;
      const [dx, dy] = DIRS[k];
      for (const [x, y] of [[o.tx + dx, o.ty], [o.tx, o.ty + dy]]) assert.notEqual(occ.get(`${x},${y}`)?.kind, 'building', `${name}: diagonal beside a building at ${x},${y}`);
    }
  }
});

test('monorail: 2 to 4 stations, each beside a straight stretch of track', async () => {
  const d = kitOf(await islandCity()).decor(), st = d.filter(o => o.kit.name === 'station');
  assert.ok(st.length >= 2 && st.length <= 4, `${st.length} stations`);
  const at = new Map(rails(d).map(o => [`${o.tx},${o.ty}`, o.variant]));
  for (const s of st) {
    const track = s.dir === 'x' ? [[s.tx, s.ty + (s.variant & 1)], [s.tx + 1, s.ty + (s.variant & 1)]] : [[s.tx + (s.variant & 1), s.ty], [s.tx + (s.variant & 1), s.ty + 1]];
    for (const [x, y] of track) assert.ok(at.has(`${x},${y}`), `station ${s.tx},${s.ty}: track at ${x},${y}`);
  }
});

test('monorail: the line is continuous and smooth, and its pieces join without a gap or a kink', async () => {
  const d = rails(kitOf(await islandCity()).decor());
  const at = new Map();
  for (const o of d) at.set(`${o.tx},${o.ty}`, [...(at.get(`${o.tx},${o.ty}`) ?? []), o.variant]);
  for (const o of d) {
    const i = o.variant & 15, out = (o.variant >> 4) & 15;
    if (i !== END && out !== END) assert.ok(((out - ((i + 4) & 7) + 8) & 7) <= 1 || ((((i + 4) & 7) - out + 8) & 7) <= 1, `turn <= 45 degrees at ${o.tx},${o.ty}`);
    for (const k of [i, out]) {
      if (k === END) continue;
      const [dx, dy] = DIRS[k], nb = at.get(`${o.tx + dx},${o.ty + dy}`);
      assert.ok(nb?.some(v => (v & 15) === ((k + 4) & 7) || ((v >> 4) & 15) === ((k + 4) & 7)), `the piece at ${o.tx},${o.ty} meets its neighbour`);
      // the curves of both pieces end at the same point with the same tangent
      const c = curveOf(o.variant), e = k === i ? c.A : c.B;
      assert.deepEqual(e, [dx * 8, dy * 8]);
    }
  }
  // the spline: no step turns more than 12 degrees
  const loop = [[0, 0], [1, 0], [2, 0], [3, 1], [3, 2], [3, 3], [2, 4], [1, 4], [0, 4], [-1, 3], [-1, 2], [-1, 1]];
  const pts = splineOf(loop, true);
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length], c = pts[(k + 2) % pts.length];
    const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    const turn = Math.abs(((t2 - t1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    assert.ok(turn < 12 * Math.PI / 180, `step ${k} turns ${(turn * 180 / Math.PI).toFixed(1)} degrees`);
    assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.2, 'no jump');
  }
});

test('monorail: cars move continuously, turn by small steps, and a shuttle stays on its line', async () => {
  const k = kitOf(await islandCity());
  const at = t => k.withMovers({ t, actors: [] }).actors.filter(a => a.model === 'train');
  let prev = at(0);
  assert.ok(prev.some(a => a.id.includes(':monorail:')), 'the train runs');
  for (let t = 0.05; t < 120; t += 0.05) {
    const cur = at(t);
    for (const a of cur) {
      const p = prev.find(q => q.id === a.id);
      assert.ok(Math.hypot(a.x - p.x, a.y - p.y) < 0.2, `${a.id} jumps at t=${t.toFixed(2)}`);
      const H = a.heads, dh = Math.min((a.head - p.head + H) % H, (p.head - a.head + H) % H);
      assert.ok(dh <= 1 || dh === H / 2, `${a.id} turns ${dh} headings at once at t=${t.toFixed(2)}`);   // H / 2: a shuttle reverses
      assert.ok(a.heads === 32 && a.head >= 0 && a.head < 32, 'a car turns through 32 headings');
    }
    prev = cur;
  }
});

test('monorail: a car sorts against every tower it overlaps on screen as their footprints say', async () => {
  const c = await islandCity(), k = kitOf(c);
  const blds = [...c.world.objects.values()].filter(o => o.kind === 'building');
  let checked = 0;
  for (let t = 0; t < 120; t += 0.25) for (const a of k.withMovers({ t, actors: [] }).actors.filter(x => x.model === 'train')) {
    const th = (a.head * 2 * Math.PI) / a.heads, ux = Math.cos(th), uy = Math.sin(th);
    const corners = [[0.5, 0.28], [0.5, -0.28], [-0.5, 0.28], [-0.5, -0.28]].map(([p, q]) => [a.x + ux * p - uy * q, a.y + uy * p + ux * q]);
    const cols = corners.map(([x, y]) => x - y), c0 = Math.min(...cols), c1 = Math.max(...cols);
    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
    for (const b of blds) {
      const w = b.w || 1, h = b.h || 1, b0 = b.tx - (b.ty + h), b1 = b.tx + w - b.ty;
      const lo = Math.max(c0, b0), hi = Math.min(c1, b1);
      if (hi - lo < 0.05) continue;
      // the car is in front of the tower, or behind it (a corner may graze a tile by a pixel or so on a curve)
      const E = 0.08, front = Math.min(...xs) >= b.tx + w - E || Math.min(...ys) >= b.ty + h - E;
      const behind = Math.max(...xs) <= b.tx + E || Math.max(...ys) <= b.ty + E;
      assert.ok(front || behind, `${a.id} at ${a.x.toFixed(2)},${a.y.toFixed(2)} inside building ${b.id}`);
      for (let s = Math.floor(lo); s < hi; s++) {
        const key = stripKey(a, s), bk = sortKey(blockStripDepth(b, s), 0, LAYER.OBJECT, s);
        assert.ok(front ? key > bk : key < bk, `${a.id} at ${a.x.toFixed(2)},${a.y.toFixed(2)} vs ${b.id} strip ${s}: drawn ${key > bk ? 'over' : 'under'} it`);
        checked++;
      }
    }
  }
  assert.ok(checked > 0, 'some car passes a tower');
});

test('monorail: every strip of a car draws over its own track there: on a straight, on a curve, and by a tower', async () => {
  const c = await islandCity(), k = kitOf(c);
  const track = new Map(rails(k.decor()).map(o => [`${o.tx},${o.ty}`, o]));
  const blds = [...c.world.objects.values()].filter(o => o.kind === 'building');
  const nearTower = (x, y) => blds.some(b => x >= b.tx - 1.5 && x <= b.tx + (b.w || 1) + 1.5 && y >= b.ty - 1.5 && y <= b.ty + (b.h || 1) + 1.5);
  const seen = { straight: 0, curve: 0, tower: 0 };
  let checked = 0;
  for (let t = 0; t < 120; t += 0.25) for (const a of k.withMovers({ t, actors: [] }).actors.filter(x => x.model === 'train')) {
    assert.ok(Array.isArray(a.body), 'a line car gives its body');
    const [[ax, ay], [bx, by]] = a.body;
    assert.ok(Math.hypot(bx - ax, by - ay) < 1.05, `${a.id}: a body at most a tile long (shorter at a shuttle's end)`);
    // every point of the body: the track piece of its tile, in the strip of its column, sorts under the car's piece there
    for (let u = 0; u <= 1; u += 1 / 32) {
      const x = ax + (bx - ax) * u, y = ay + (by - ay) * u, tx = Math.floor(x), ty = Math.floor(y), r = track.get(`${tx},${ty}`);
      if (!r) continue;
      // the point's strip s is one of the tile's two strips (col - 1, col): the track piece there is that tile's slice
      const s = Math.floor(x - y), rk = sortKey(blockStripDepth(r, s), 0, LAYER.OBJECT, s);
      assert.ok(stripKey(a, s) > rk, `${a.id} at ${a.x.toFixed(2)},${a.y.toFixed(2)} strip ${s}: under its track at ${tx},${ty}`);
      checked++;
    }
    const straight = a.bank === 0 && Math.abs((ax - bx) * (ay - by)) < 1e-6;
    seen[straight ? 'straight' : 'curve']++;
    if (nearTower(a.x, a.y)) seen.tower++;
  }
  assert.ok(checked > 0 && seen.straight > 0 && seen.curve > 0 && seen.tower > 0, JSON.stringify({ checked, ...seen }));
});
