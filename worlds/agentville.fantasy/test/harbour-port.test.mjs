import '../../../tools/test-support/ensure-mods-index.mjs';
// The harbour grows into a port (venues.js, tiers 5-7): a step of technology a tier, wharf berths for the big ships, the
// terminal built over open water so the village never moves, and ships at anchor coming in as soon as there is room.
import test from 'node:test';
import assert from 'node:assert/strict';

const { VENUES, levelOf, decodeLevel, harbourGeom, PIER_ID, WHARF_ID, wharfBerths } = await import('../venues.js');
const { DOCK_REACH, dockSite, dockVenue } = await import('../layout/dock.js');
const { assignBerths } = await import('../../../engine/world/venue.js');
const { resolveMod } = await import('../../../engine/mod/registry.js');
const { toWorldInput } = await import('../../../engine/mod/input.js');
const { buildWorld } = await import('../../../engine/world/build.js');
const { viewFromFixture, loadFixture } = await import('../../../tools/test-support/engine/world-views.mjs');

const H = VENUES.harbour;
const SITE = { kind: 'harbour', rect: { x: -60, y: 0, w: 140, h: 60 }, anchor: { tx: 40, ty: 10 }, data: { cx: 40, foot: 10, sea: 11 } };
const planAt = (tier, rank = 1) => H.plan({ site: SITE, level: levelOf(tier, rank) });
const models = t => new Set(planAt(t).objects.map(o => o.model));
const mod = resolveMod('agentville.fantasy');
const ship = (i, model = 'cutter') => ({ id: `s#${i}`, state: 'loading', spec: { as: 'venue', venue: 'harbour', model } });
const assign = (t, specs, prev = {}) => assignBerths({ id: 'dock', kind: 'harbour', berths: planAt(t).berths }, specs, prev, { mod });

test('each tier from 5 is a step of technology: what it builds and what it retires', () => {
  const has = (t, ...ms) => ms.forEach(m => assert.ok(models(t).has(m), `tier ${t} has ${m}`));
  const not = (t, ...ms) => ms.forEach(m => assert.ok(!models(t).has(m), `tier ${t} has no ${m}`));
  not(4, 'treadcrane', 'customs', 'bondstore', 'jibcrane', 'apron', 'runecrane');
  has(5, 'treadcrane', 'customs', 'bondstore', 'cistern', 'goodsheap'); not(5, 'crane', 'jibcrane', 'track', 'apron');
  has(6, 'jibcrane', 'track', 'drays', 'cargolot', 'cask', 'apron', 'slipway', 'ropewalk', 'timberstack', 'sawpit');
  not(6, 'treadcrane', 'cistern', 'runecrane', 'warehouse', 'exchange');
  has(7, 'runecrane', 'lightorb', 'cargolot', 'track', 'drays', 'exchange', 'apron'); not(7, 'treadcrane', 'slipway', 'bw.south');
  // a fantasy port: nothing of the industrial age at any tier
  const MODERN = /steam|portal|gantry|flood|tank|boxes|rails|wagons|container|lorry|straddle|feeder|watertower|coal|minecart/;
  for (let t = 1; t <= 7; t++) for (const m of models(t)) assert.ok(!MODERN.test(m), `tier ${t}: ${m} is not of the setting`);
  for (const t of [5, 6, 7]) assert.ok(planAt(t).objects.filter(o => o.model === 'pier').every(o => o.variant >= 4), `tier ${t}: stone piers`);
  assert.ok(planAt(4).objects.filter(o => o.model === 'pier').every(o => o.variant < 4), 'tier 4: timber piers');
  const n = [4, 5, 6, 7].map(t => planAt(t).objects.length);
  assert.ok(n[1] > n[0] && n[2] > n[1] && n[3] > n[2], `denser each tier: ${n}`);
  for (const t of [5, 6, 7]) assert.ok(planAt(t).objects.length <= 256, 'within the engine object cap');
});

test('tiers 1-4 plan exactly as before the port (same objects and berths)', () => {
  // the tier-4 plan's object ids and models are the classic harbour's; no port object leaks below tier 5
  for (let t = 1; t <= 4; t++) for (const o of planAt(t).objects) assert.match(o.model, /^(pier|bollard|skiff|lamp|banner|crates|quay|crane|warehouse|buoy|breakwater|lighthouse|beacon)$/);
  assert.equal(planAt(4).berths.filter(b => WHARF_ID.test(b.id)).length, 0);
});

test('wharf berths: one big ship each, along the wharf face, clear of each other, the lighthouse and the mouth', () => {
  for (const t of [6, 7]) {
    const G = harbourGeom(SITE.data, levelOf(t)), W = wharfBerths(G), south = W.filter(b => b.face === 0);
    assert.ok(south.every(b => b.ty === G.wharf.y1 + 1), 'alongside the south face');
    for (let i = 1; i < south.length; i++) assert.ok(south[i].tx - south[i - 1].tx >= 5, 'a brig (4.5 tiles) fits each');
    assert.ok(south.every(b => b.tx + 3.75 < G.bw.tip && b.tx > G.wharf.x0 - 1), 'short of the lighthouse and the mouth');
    const objs = planAt(t).objects, hit = (x, y) => objs.some(o => x >= o.tx && x < o.tx + o.w && y >= o.ty && y < o.ty + o.h);
    for (const b of W) for (let k = 0; k < 4; k++) {
      const x = b.face === 0 ? b.tx + k : b.tx, y = b.face === 0 ? b.ty : b.ty + k;
      assert.ok(!hit(x, y), `${b.id}: the hull's water is clear (${x},${y})`);
    }
  }
});

test('the anchor bug: ships at anchor at tier 4 come in to free pier berths when the harbour grows (piers stay stable)', () => {
  const specs = Array.from({ length: 40 }, (_, i) => ship(i, i % 7 === 3 ? 'brig' : 'cutter'));
  const a4 = assign(4, specs), anchored = specs.filter(s => !PIER_ID.test(a4[s.id])).map(s => s.id);
  assert.ok(anchored.length >= 10, `tier 4 overflows to anchor (${anchored.length})`);
  for (const t of [5, 6, 7]) {
    const a = assign(t, specs, a4), at = specs.filter(s => !PIER_ID.test(a[s.id]) && !WHARF_ID.test(a[s.id]));
    // none waits at anchor while a berth it fits is free: any pier or wharf berth for a small ship; a wharf berth or a
    // pier berth with the one inside it free for a brig (a brig's hull is a berth and a half)
    const berths = planAt(t).berths, held = new Set(Object.values(a)), free = b => b && !held.has(b.id);
    const inner = b => berths.find(o => PIER_ID.test(o.id) && o.tx === b.tx && o.ty === b.ty - 3);
    for (const s of at) {
      const fits = s.spec.model === 'brig' ? berths.some(b => (WHARF_ID.test(b.id) && free(b)) || (PIER_ID.test(b.id) && free(b) && free(inner(b))))
        : berths.some(b => (PIER_ID.test(b.id) || WHARF_ID.test(b.id)) && free(b));
      assert.ok(!fits, `tier ${t}: ${s.id} (${s.spec.model}) waits at anchor while a berth it fits is free`);
    }
    if (t >= 6) assert.deepEqual(at.map(s => s.id), [], `tier ${t}: nobody at anchor`);
    for (const s of specs) if (PIER_ID.test(a4[s.id]) && planAt(t).berths.some(b => b.id === a4[s.id])) assert.equal(a[s.id], a4[s.id], `${s.id} keeps its pier berth`);
    assert.deepEqual(assign(t, specs, a), a, `tier ${t}: stable across polls`);
  }
});

test('the anchor bug: a ship that still has to wait keeps its own anchor berth', () => {
  const n = planAt(4).berths.length, specs = Array.from({ length: n }, (_, i) => ship(i));
  const a = assign(4, specs), waiting = specs.map(s => s.id).filter(id => !PIER_ID.test(a[id]));
  assert.ok(waiting.length >= 2);
  const [p, q] = [waiting[0], waiting[waiting.length - 1]], swapped = { ...a, [p]: a[q], [q]: a[p] }, b = assign(4, specs, swapped);
  assert.deepEqual([b[p], b[q]], [a[q], a[p]], 'each keeps its own anchor berth: no shuffle among the waiting');
});

// the real layout: the terminal and the port buildings never land on the island, and the site rect does not grow with the level
const WATER = new Set(mod.terrain.classes.filter(c => c.water).map(c => c.code));
function worldWith(name, n) {
  const fx = structuredClone(loadFixture(`${name}.json`));
  const L = fx.dock.loading;
  fx.dock.loading = Array.from({ length: n }, (_, i) => ({ ...L[i % L.length], href: `https://example.invalid/dock/pull/${900 + i}` }));
  const { input, serverId } = toWorldInput(viewFromFixture(fx), { seed: 7, salt: '7', env: {}, features: mod.features });
  return buildWorld(input, { v: 1, seed: 7, blocks: {}, lots: {} }, { mod, now: fx.now, seed: 7, serverId });
}

test('fixtures: every tier 5-7 port fits its site with no venue lint, over water or the cove clearing only; the rect is the same at every tier', () => {
  for (const name of ['harbour', 'citydemo']) {
    let rect = null;
    for (const [n, tier] of [[16, 4], [25, 5], [40, 6], [60, 7]]) {
      const w = worldWith(name, n), v = w.venues.dock, sea = v.ty + 1;
      assert.equal(decodeLevel(v.level).tier, tier, `${name} ${n}: tier`);
      assert.deepEqual(w.lint.filter(l => String(l.kind).startsWith('venue')), [], `${name} ${n}: no venue lint`);
      rect ??= v.rect; assert.deepEqual(v.rect, rect, `${name}: the site rect does not depend on the level`);
      for (const o of w.objects.values()) {
        if (o.data?.venue !== 'dock') continue;
        for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) {
          const x = o.tx + i, y = o.ty + j, land = !WATER.has(w.grid.get('terrain', x, y));
          assert.ok(!land || (x >= v.tx - 22 && x <= v.tx + 26 && y <= sea + 2), `${name} ${n}: ${o.id} is on island land at ${x - v.tx},${y - sea}`);
          assert.ok(w.grid.inBounds(x, y), `${o.id} inside the world`);
        }
      }
      for (const b of v.berths) assert.ok(WATER.has(w.grid.get('terrain', b.tx, b.ty)), `${b.id} on water`);
    }
  }
});

test('the site: west far enough for the terminal, deep enough for its anchorage, and the bounds show it', () => {
  const G = harbourGeom(SITE.data, levelOf(7)), D = { cx: 40, foot: 10, sea: 11, x0: 20, x1: 64 }, r = dockVenue(D).rect;
  const xs = [...planAt(7).objects.flatMap(o => [o.tx, o.tx + o.w - 1]), ...planAt(7).berths.map(b => b.tx)];
  assert.ok(Math.min(...xs) >= r.x && Math.max(...xs) < r.x + r.w);
  assert.ok(Math.max(...planAt(7).berths.map(b => b.ty)) + 2 <= D.sea + DOCK_REACH);
  assert.ok(G.wharf.y0 > G.tail && G.yard.y0 >= D.sea + 3, 'the terminal is out at sea, past the reach of the island');
});

test('vehicles: hand carts at tier 5, ox carts at 6, cargo golems and ox carts at 7, on paved ground and clear of every block', async () => {
  const { spawnYardVehicles } = await import('../ambient/yard.js');
  const WATER = new Set(mod.terrain.classes.filter(c => c.water).map(c => c.code));
  const want = { 4: [], 5: ['cart'], 6: ['cart', 'oxcart'], 7: ['golem', 'oxcart'] };
  for (const N of [16, 25, 40, 60]) {
    const fx = structuredClone(loadFixture('harbour.json')), L = fx.dock.loading;
    fx.dock.loading = Array.from({ length: N }, (_, i) => ({ ...L[i % L.length], href: `https://example.invalid/dock/pull/${900 + i}` }));
    const { input, serverId } = toWorldInput(viewFromFixture(fx), { seed: 7, salt: '7', env: { reduceMotion: false, zoom: 1 }, features: mod.features });
    const w = buildWorld(input, { v: 1, seed: 7, blocks: {}, lots: {} }, { mod, now: fx.now, seed: 7, serverId });
    const tier = decodeLevel(w.venues.dock.level).tier, specs = spawnYardVehicles(w, () => 0.5);
    assert.deepEqual([...new Set(specs.map(s => s.model))].sort(), want[tier], `${N} PRs (tier ${tier})`);
    const block = new Set(), deck = new Set();
    for (const o of w.objects.values()) for (let j = 0; j < (o.h || 1); j++) for (let i = 0; i < (o.w || 1); i++) {
      const k = `${o.tx + i},${o.ty + j}`; if (o.walk === 'block') block.add(k); else if (o.deck) deck.add(k);
    }
    for (const s of specs) {
      assert.equal(s.kind, 'cart'); assert.ok(s.route.length >= 2);
      for (let i = 0; i + 1 < s.route.length; i++) {
        const [ax, ay] = s.route[i], [bx, by] = s.route[i + 1];
        assert.ok(ax === bx || ay === by, `${s.id}: legs run along the grid`);
        const n = Math.max(1, Math.abs(bx - ax) + Math.abs(by - ay));
        for (let k = 0; k <= n; k++) {
          const x = Math.floor(ax + (bx - ax) * k / n), y = Math.floor(ay + (by - ay) * k / n), key = `${x},${y}`;
          assert.ok(!block.has(key), `${s.id} runs into a block at ${key}`);
          assert.ok(!WATER.has(w.grid.get('terrain', x, y)) || deck.has(key), `${s.id} drives into the water at ${key}`);
        }
      }
    }
  }
});

test('vehicles run their routes in the sim (they move, turn, and come back); a big ship at a wharf berth is a galleon', async () => {
  const { fantasyMod, simMod, navMod, SEED } = await import('../../../tools/test-support/engine/sim-harness.mjs');
  // built as the app builds it: with the world's features, so the PRs loading count for the tier (sim-harness buildFrom has none)
  const buildFrom = f => {
    const { input, serverId } = toWorldInput(viewFromFixture(f), { seed: SEED, salt: String(SEED), env: { reduceMotion: false, zoom: 1 }, features: mod.features });
    const world = buildWorld(input, { v: 1, seed: SEED, blocks: {}, lots: {} }, { mod, now: f.now, seed: SEED, serverId });
    return { world, nav: navMod.createNav(world), input, serverId };
  };
  const { venueAssignments } = await import('../../../engine/world/venue.js');
  const fx = structuredClone(loadFixture('harbour.json')), L = fx.dock.loading;
  fx.dock.loading = Array.from({ length: 60 }, (_, i) => ({ ...L[i % L.length], href: `https://example.invalid/dock/pull/${900 + i}` }));
  const built = buildFrom(fx), { world, nav } = built, fm = fantasyMod();
  const input = { ...built.input, prs: built.input.prs.map(p => ({ ...p, state: 'loading' })) };
  const berths = venueAssignments(world, input, fm, { venues: {} }, {}).prs;
  const sim = simMod.createSim({ world, nav, seed: SEED, mod: fm, serverId: built.serverId, clock: { dayLength: 600, phase0: 0.3 } });
  sim.applySnapshot(input, { berths });
  const yard = () => [...sim.actors.values()].filter(a => String(a.id).startsWith('yard:'));
  assert.ok(yard().length >= 4, 'the terminal has its vehicles');
  const start = new Map(yard().map(a => [a.id, [a.x, a.y]])), faces = new Map(yard().map(a => [a.id, new Set()]));
  let far = 0;
  for (let i = 0; i < 1200; i++) {
    sim.step(0.05);
    for (const a of yard()) faces.get(a.id).add(a.face);
  }
  for (const a of yard()) { const [x, y] = start.get(a.id); if (Math.abs(a.x - x) + Math.abs(a.y - y) > 0.5 || faces.get(a.id).size > 1) far++; }
  assert.ok(far >= yard().length - 1, 'the vehicles drive');
  const galleons = [...sim.actors.values()].filter(a => a.kind === 'token' && a.hull === 'galleon');
  assert.ok(galleons.length > 0 && galleons.every(a => a.model === 'brig' && WHARF_ID.test(a.berth)), 'brigs at the wharf are galleons');
});
