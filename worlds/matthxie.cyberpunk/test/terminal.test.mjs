// The container terminal of matthxie.cyberpunk (art/terminal.js): a working layout at 0, 6 and 16 hulls and at two sizes of
// town. Quay cranes stand over the held bays at the edge only (the berth art), the apron under them is clear, the yard is
// blocks with lanes, the fence has a road gate and a rail gate, the monorail's freight spur ends inside, the breakwater
// keeps a channel, and the movers are few and stay on the yard's lanes. Look only: the countryside it paves stays in the
// world.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeView } from '../../../contract/index.js';
import { toWorldInput, resolveMod } from '../../../engine/index.js';
import { buildWorld } from '../../../engine/world/build.js';
import { venueAssignments } from '../../../engine/world/venue.js';
import { createArtKit } from '../../../render/art-kit.js';
import { ROOT, viewToSource } from '../../../tools/test-support/plugin-harness.mjs';
import { ART } from '../art/index.js';
import { frameOf, landEndOf } from '../art/terminal.js';

const FX = JSON.parse(fs.readFileSync(path.join(ROOT, 'adapters/switchboard/fixtures/islands/islands-ships.json'), 'utf8'));
const key = (x, y) => `${x},${y}`;
const memo = new Map();

/** The islands fixture with cal's island in this world: `sessions` sessions (2: a neighbourhood, 24: a city) and `ships` hulls. */
async function island(ships, sessions) {
  const k = `${ships}|${sessions}`;
  if (memo.has(k)) return memo.get(k);
  const { default: adapters } = await import('../../../adapters/index.js');
  const base = FX.sessions.find(s => s.engineerHandle === 'cal');
  const list = [...FX.sessions.filter(s => s.engineerHandle !== 'cal'), ...Array.from({ length: sessions }, (_, i) => ({ ...base, handle: `cal-s${i}`, branch: `work/s${i}`, status: i % 3 ? 'working' : 'idle' }))];
  const worlds = { cal: 'matthxie.cyberpunk' };
  const snap = viewToSource(adapters.switchboard.toSnapshot({ ...FX, sessions: list, prs: { ...FX.prs, cal: [] }, worlds }, { now: FX.now, islands: true, worlds }));
  snap.dock ||= { loading: [], sailed: [] };
  const agentId = snap.agents.find(a => String(a.id).includes(':cal:')).id;
  for (let i = 0; i < ships; i++) snap.dock.loading.push({ id: 300 + i, agentId });
  const { input } = toWorldInput(makeView(snap, { now: snap.now }), { seed: 1, features: ['prs.loading'] });
  const mod = resolveMod(), persisted = { v: 1, seed: 1, blocks: {}, lots: {} };
  const world = buildWorld(input, persisted, { mod, now: snap.now, seed: 1 });
  const ven = Object.values(world.venues).find(v => v.kind === 'jetty' && v.owner === 'cal');
  const kit = createArtKit({ world, mod, resolve: resolveMod });
  const out = { world, ven, kit, asg: venueAssignments(world, input, mod, persisted, {}), decor: kit.decor().filter(o => o.project === 'cal') };
  memo.set(k, out);
  return out;
}
const tilesOf = o => { const r = []; for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) r.push(key(o.tx + i, o.ty + j)); return r; };
const named = (decor, n) => decor.filter(o => o.kit.name === n);
const FLOOR = new Set(['yard', 'quay', 'hookup', 'seawall']);

test('terminal: every piece of a real terminal is there, and it grows with the town', async () => {
  const small = await island(0, 2), city = await island(0, 24);
  for (const [name, { decor }] of [['small', small], ['city', city]]) {
    for (const n of ['yard', 'cblock', 'fence', 'tgate', 'hookup', 'ctower', 'sts', 'breakwater', 'beacon', 'buoy', 'quay']) assert.ok(named(decor, n).length > 0, `${name}: ${n}`);
    const gates = named(decor, 'tgate').map(o => o.variant & 1).sort();
    assert.deepEqual(gates, [0, 1], `${name}: a road gate and a rail gate`);
    assert.equal(named(decor, 'beacon').length, 2, `${name}: a harbour light each side of the channel`);
    assert.deepEqual(named(decor, 'beacon').map(o => o.variant & 1).sort(), [0, 1], `${name}: one red, one green`);
  }
  assert.ok(named(city.decor, 'cblock').length > named(small.decor, 'cblock').length, 'more blocks in a city');
  assert.ok(named(city.decor, 'cblock').some(o => o.variant & 8), 'reefers in a city');
  assert.ok(named(city.decor, 'rmg').length > 0 && named(small.decor, 'rmg').length === 0, 'yard gantries in a city only');
  assert.ok(named(city.decor, 'breakwater').length > named(small.decor, 'breakwater').length, 'a longer breakwater (with its arms) in a city');
});

test('terminal: the static terminal is the same at 0, 6 and 16 hulls (the hulls only add their cranes)', async () => {
  const TERMINAL = new Set(['yard', 'cblock', 'rmg', 'sts', 'hookup', 'ctower', 'fence', 'tgate', 'breakwater', 'beacon', 'buoy', 'quay']);
  const sig = d => d.filter(o => TERMINAL.has(o.kit.name)).map(o => `${o.kit.name}@${o.tx},${o.ty},${o.w}x${o.h}/${o.variant}`).sort();
  const base = sig((await island(0, 24)).decor);
  for (const n of [6, 16]) assert.deepEqual(sig((await island(n, 24)).decor), base, `${n} hulls`);
});

test('terminal: a quay crane stands over each held bay at the edge, and only there; its apron is clear', async () => {
  for (const n of [0, 6, 16]) {
    const { ven, kit, asg, decor } = await island(n, 24);
    const bays = kit.withMovers({ t: 0, actors: [], berths: asg.prs }).actors.filter(a => a.berthArt);
    assert.equal(bays.length, n, `${n}: one berth actor per hull`);
    const held = Object.values(asg.prs).filter(b => b.venue === ven.id);
    const edge = held.filter(b => /^q0\./.test(b.berth)).length;
    assert.equal(bays.filter(a => a.row === 0).length, edge, `${n}: the cranes are the held bays at the edge`);
    const edgeBays = ven.berths.filter(b => /^q0\./.test(b.id)).length;
    if (n >= 6) assert.equal(edge, Math.min(n, edgeBays), `${n}: the first hulls take the bays under the cranes`);
    if (n === 16) assert.ok(bays.some(a => a.row > 0), '16: the rest lie at anchor inside the breakwater');
    // the berth art draws a crane on a row-0 berth only
    const p = row => ({ n: 1, v: 1, dir: 'x', len: ART.craft.len, face: 0, row });
    const ext = e => (e[2] - e[0]) * (e[3] - e[1]);
    assert.ok(ext(ART.craft.berth.extent(p(0))) > 4 * ext(ART.craft.berth.extent(p(1))), 'a crane over an edge bay');
    // the crane's footprint (3 to 5 tiles inland of the bay's land end) holds no standing decor, for every edge bay
    const F = frameOf(ven, 1), standing = new Set(decor.filter(o => !FLOOR.has(o.kit.name)).flatMap(tilesOf));
    for (const b of ven.berths.filter(b => /^q0\./.test(b.id))) {
      const [u, v] = F.UV(...landEndOf(b));
      for (let k = 2; k <= 5; k++) assert.ok(!standing.has(key(...F.T(u, v + k))), `${b.id}: clear apron ${k} tiles in`);
    }
  }
});

test('terminal: decor keeps off the bays; the breakwater leaves an open, lit channel', async () => {
  const { ven, decor } = await island(16, 24);
  const bays = new Set(ven.berths.flatMap(b => [0, 1, 2].map(i => (b.face & 1 ? key(b.tx, b.ty + i) : key(b.tx + i, b.ty)))));
  for (const o of decor) for (const t of tilesOf(o)) assert.ok(!bays.has(t), `${o.kit.name} on a bay at ${t}`);
  const beacons = named(decor, 'beacon');
  const [a, b] = beacons.sort((p, q) => p.tx - q.tx);
  assert.equal(a.ty, b.ty, 'the heads face each other');
  for (let x = a.tx + 1; x < b.tx; x++) assert.ok(!decor.some(o => o.kit.name === 'breakwater' && o.tx === x && o.ty === a.ty), `the channel at ${x} is open`);
  const lead = named(decor, 'buoy').filter(o => o.ty > a.ty);
  assert.ok(lead.some(o => o.variant & 2) && lead.some(o => (o.variant & 3) === 1) && lead.some(o => (o.variant & 3) === 0), 'channel lights and red and green buoys lead out');
});

test('terminal: roads and rail connect: the road gate is on the road in, the freight spur ends at its terminus inside', async () => {
  for (const s of [2, 24]) {
    const { world, ven, kit, decor } = await island(6, s);
    const g = world.grid, road = (x, y) => { const i = g.idx(x, y); return i >= 0 && !!g.road[i]; };
    const gate = named(decor, 'tgate').find(o => !(o.variant & 1));
    const onRoad = tilesOf(gate).filter(t => road(...t.split(',').map(Number)));
    assert.ok(onRoad.length >= 1, `${s}: the gate stands over the road`);
    // the road through the gate reaches the venue
    const seen = new Set(onRoad), queue = [...onRoad], goal = new Set();
    for (let y = ven.ty - 2; y <= ven.ty + 1; y++) for (let x = ven.tx - 1; x <= ven.tx + 2; x++) goal.add(key(x, y));
    let reached = false;
    while (queue.length && !reached) {
      const [x, y] = queue.shift().split(',').map(Number);
      if (goal.has(key(x, y))) reached = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(x + dx, y + dy); if (!seen.has(k) && road(x + dx, y + dy)) { seen.add(k); queue.push(k); } }
    }
    assert.ok(reached, `${s}: the road from the gate reaches the quay`);
    // the spur: the rail gate is on the track and the terminus platform is inside the fence
    const rails = new Set(named(decor, 'rail').map(o => key(o.tx, o.ty)));
    const rg = named(decor, 'tgate').find(o => o.variant & 1);
    assert.ok(rails.has(key(rg.tx, rg.ty)), `${s}: the rail gate is on the track`);
    const fenceY = rg.ty, yard = new Set(named(decor, 'yard').map(o => key(o.tx, o.ty)));
    const term = named(decor, 'station').find(o => tilesOf(o).some(t => yard.has(t)));
    assert.ok(term && term.ty > fenceY, `${s}: the freight terminus is inside the fence`);
    const shuttle = kit.describe().cal.movers.find(m => m.id === 'shuttle');
    assert.ok(shuttle, `${s}: a shuttle runs the spur`);
  }
});

test('terminal: few movers, on the yard: carriers between the blocks and the cranes, trolleys on their gantries', async () => {
  for (const [s, want] of [[2, 1], [24, 3]]) {
    const { kit, decor } = await island(6, s);
    const ms = kit.describe().cal.movers;
    const carriers = ms.filter(m => m.model === 'carrier');
    assert.equal(carriers.length, want, `${s}: carriers`);
    assert.ok(ms.filter(m => ['carrier', 'trolley', 'truck'].includes(m.model)).length <= 6, `${s}: at most 6 terminal movers`);
    const floor = new Set(named(decor, 'yard').map(o => key(o.tx, o.ty)));
    for (const m of carriers) for (const [x, y] of m.path) assert.ok(floor.has(key(Math.floor(x), Math.floor(y))), `${s}: carrier at ${x},${y} on the yard`);
    const gantries = named(decor, 'rmg').map(o => new Set(tilesOf(o)));
    for (const m of ms.filter(m => m.model === 'trolley')) assert.ok(gantries.some(gs => m.path.every(([x, y]) => gs.has(key(Math.floor(x), Math.floor(y))))), `${s}: a trolley on its gantry`);
    // the frames are a cached pure function of the frame time
    const a = kit.withMovers({ t: 7.25, actors: [] }).actors, b = kit.withMovers({ t: 7.25, actors: [] }).actors;
    assert.deepEqual(a.map(x => [x.id, x.x, x.y]), b.map(x => [x.id, x.x, x.y]));
  }
});

test('terminal: the countryside under the yard is hidden (look only), and nothing outside it', async () => {
  const { world, kit, decor } = await island(0, 24);
  const paved = new Set(decor.filter(o => o.kit.name === 'yard' || o.kit.name === 'cblock').flatMap(tilesOf));
  let hidden = 0, kept = 0;
  for (const o of world.objects.values()) {
    if (o.kind !== 'tree') continue;
    const under = tilesOf({ tx: o.tx, ty: o.ty, w: Math.max(1, o.w | 0), h: Math.max(1, o.h | 0) }).every(t => paved.has(t));
    // a hidden object draws the empty art (no name after the kit's owner)
    const m = kit.modelOf(o), empty = /^kit:[^/]+\/~/.test(m ?? '');
    if (under) { assert.ok(empty, `tree ${o.id} under the yard is hidden (${m})`); hidden++; } else if (m && !empty) kept++;
  }
  assert.ok(hidden > 0 && kept > 0, `${hidden} hidden, ${kept} kept`);
  assert.ok(world.objects.size > 0 && [...world.objects.values()].some(o => o.kind === 'tree' && paved.has(key(o.tx, o.ty))), 'the trees stay in the world');
});
