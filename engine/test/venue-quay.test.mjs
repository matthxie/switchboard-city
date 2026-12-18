// Quay berths (engine/world/quay.js, FEATURES 'venues.quay'): a venue's berths in rows along the edge of its land.
import '../../tools/test-support/ensure-mods-index.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanQuay, quayBerths, bayTiles, seawardOf, BAY_SPAN, QUAY_DEFAULTS } from '../world/quay.js';
import { buildVenues, venueAssignments } from '../world/venue.js';
import { WorldGrid } from '../core/grid.js';
import { ObjectStore } from '../core/objects.js';
import { FEATURES } from '../mod/api.js';
import { makeView } from '../../contract/index.js';
import { toWorldInput, resolveMod } from '../index.js';
import { buildWorld } from '../world/build.js';
import { layoutOf } from '../../tools/test-support/skin-sig.mjs';
import { ROOT, viewToSource } from '../../tools/test-support/plugin-harness.mjs';

const key = (x, y) => `${x},${y}`;
/** A map from rows of text: '#' land, '~' water, 'o' water with something on it. Origin (0, 0) top-left. */
function mapOf(rows) {
  const at = (x, y) => rows[y]?.[x];
  return { free: (x, y) => at(x, y) === '~', land: (x, y) => at(x, y) === '#' };
}

test('venues.quay is a FEATURES capability', () => assert.ok(FEATURES.includes('venues.quay')));

test('cleanQuay: defaults, limits, kinds, unknown keys', () => {
  assert.deepEqual(cleanQuay(undefined), { spec: null, problems: [] });
  assert.equal(cleanQuay([]).spec, null);
  const d = cleanQuay({}).spec;
  assert.deepEqual({ ...d }, { kinds: null, ...QUAY_DEFAULTS });
  const r = cleanQuay({ reach: 99, pitch: 0, rows: 2, kinds: ['jetty'], extra: 1 });
  assert.deepEqual({ ...r.spec, kinds: [...r.spec.kinds] }, { kinds: ['jetty'], reach: QUAY_DEFAULTS.reach, pitch: QUAY_DEFAULTS.pitch, rows: 2 });
  assert.equal(r.problems.length, 3);
  assert.ok(Object.isFrozen(r.spec));
});

test('quayBerths: row 0 a tile off the land edge (centre out, every bay on free water with open water round it), then a straight row past it', () => {
  //            0123456789012345678
  const rows = ['###################',   // 0: the anchor row (x 9)
                '#######~~~~~~~~####',   // 1
                '##~~~~~~~~~~~~~~~~#',   // 2
                '~~~~~~~~~~~~~~~~~~~',   // 3 ..
                '~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~',
                '~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~'];
  const m = mapOf(rows), site = { anchor: { tx: 9, ty: 0 }, rect: { x: 8, y: 1, w: 3, h: 2 } };
  const spec = cleanQuay({ reach: 8, pitch: 2, rows: 2 }).spec;
  const b = quayBerths(site, m, spec);
  // row 0 in fill order: 0, -2, +2, -4, +4, -6, +6, -8, +8; QUAY_GAP (1) water tile off the edge, one more where land is
  // in the ring round the bay at the gap (-2: x 6 is land on row 1; -6 and 6, -8 and 8 likewise)
  const row0 = b.filter(x => x.id.startsWith('q0.'));
  assert.deepEqual(row0.map(x => [x.id, x.tx, x.ty]), [
    ['q0.0', 9, 2], ['q0.-2', 7, 3], ['q0.2', 11, 2], ['q0.-4', 5, 3], ['q0.4', 13, 2], ['q0.-6', 3, 3], ['q0.6', 15, 3], ['q0.-8', 1, 4], ['q0.8', 17, 4]]);
  for (const x of row0) {
    assert.equal(x.face, 1);
    assert.ok(m.free(x.tx, x.ty - 1), `${x.id}: open water between the bay and the edge`);
    assert.ok(m.land(x.tx, x.ty - 2) || m.land(x.tx, x.ty - 3), `${x.id} moors off the land`);
    for (let y = x.ty - 1; y <= x.ty + BAY_SPAN; y++) for (let i = -1; i <= 1; i++) assert.ok(!m.land(x.tx + i, y), `${x.id}: no land beside the bay`);
  }
  // row 1: one straight line just past row 0's farthest end (row 4 + 2 = 6)
  const row1 = b.filter(x => x.id.startsWith('q1.'));
  assert.equal(row1.length, 9);
  assert.ok(row1.every(x => x.ty === 7 && x.face === 1));
  // no tile twice, every tile free water
  const seen = new Set();
  for (const x of b) for (const [tx, ty] of bayTiles(x)) { assert.ok(m.free(tx, ty)); assert.ok(!seen.has(key(tx, ty))); seen.add(key(tx, ty)); }
  assert.deepEqual(quayBerths(site, m, spec), b, 'deterministic');
});

test('cleanQuay: along is true or false (absent when off)', () => {
  assert.equal(cleanQuay({ along: true }).spec.along, true);
  assert.equal('along' in cleanQuay({ along: false }).spec, false);
  const r = cleanQuay({ along: 'yes' });
  assert.equal('along' in r.spec, false);
  assert.equal(r.problems.length, 1);
});

test('quayBerths along: one straight row 0 alongside a ragged edge, bays along it with a lane between, then rows past it', () => {
  //            0123456789012345678901
  const rows = ['######################',   // 0: the anchor row (x 10)
                '#####~~~~~~~##########',   // 1
                '~~~~~~~~~~~~~~~##o####',   // 2: 'o' water under an object
                '~~~~~~~~~~~~~~~~~~~~~~',   // 3 ..
                '~~~~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~~~~',
                '~~~~~~~~~~~~~~~~~~~~~~', '~~~~~~~~~~~~~~~~~~~~~~'];
  const m = mapOf(rows), site = { anchor: { tx: 10, ty: 0 }, rect: { x: 9, y: 1, w: 3, h: 2 } };
  const spec = cleanQuay({ reach: 8, pitch: 4, rows: 3, along: true }).spec;
  const b = quayBerths(site, m, spec);
  const row0 = b.filter(x => x.id.startsWith('q0.')), row1 = b.filter(x => x.id.startsWith('q1.'));
  // offsets 0, -4 and -8 want row 3 (a tile off the edge); +4 has land in its ring and +8 the object
  assert.ok(row0.length >= 2 && row0.every(x => x.ty === row0[0].ty), 'one straight row');
  for (const x of row0) {
    assert.equal(x.face, 0, 'seaward +y: the bay runs along +x');
    for (const [tx, ty] of bayTiles(x)) {
      assert.equal(ty, x.ty);
      assert.ok(m.free(tx, ty) && m.free(tx, ty - 1), `${x.id}: free, a tile of water off the edge`);
      let y = ty - 1;
      while (y > 0 && m.free(tx, y)) y--;
      assert.ok(m.land(tx, y), `${x.id}: column ${tx} meets the land over open water`);
    }
  }
  assert.ok(!row0.some(x => bayTiles(x).some(([tx]) => tx === 17)), 'no bay off the object');
  // lanes: no two bays touch along the row
  const xs = row0.map(x => x.tx).sort((p, q) => p - q);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= BAY_SPAN + 1);
  assert.ok(row1.length > 0 && row1.every(x => x.ty === row0[0].ty + 2 && x.face === 0), 'row 1 a lane past row 0');
  const seen = new Set();
  for (const x of b) for (const t of bayTiles(x)) { assert.ok(!seen.has(key(...t))); seen.add(key(...t)); }
  assert.deepEqual(quayBerths(site, m, spec), b, 'deterministic');
});

test('quayBerths: every seaward direction gives the right face and the bay north corner (x and y facings)', () => {
  const land = (x, y) => (x * x + y * y) <= 4, free = (x, y) => !land(x, y) && Math.abs(x) < 20 && Math.abs(y) < 20;
  const spec = cleanQuay({ reach: 0 + 2, pitch: 2, rows: 1 }).spec;
  const cases = [[{ x: 3, y: -1, w: 2, h: 3 }, 0, { dx: 1, dy: 0 }], [{ x: -1, y: 3, w: 3, h: 2 }, 1, { dx: 0, dy: 1 }],
    [{ x: -5, y: -1, w: 2, h: 3 }, 2, { dx: -1, dy: 0 }], [{ x: -1, y: -5, w: 3, h: 2 }, 3, { dx: 0, dy: -1 }]];
  for (const [rect, face, dir] of cases) {
    const site = { anchor: { tx: 0, ty: 0 }, rect };
    assert.deepEqual(seawardOf(site.anchor, rect), dir);
    const b = quayBerths(site, { free, land }, spec);
    assert.ok(b.length > 0, `face ${face}`);
    for (const x of b) {
      assert.equal(x.face, face);
      const t = bayTiles(x);
      assert.equal(t.length, BAY_SPAN);
      assert.deepEqual(t[0], [x.tx, x.ty], 'the berth names the bay north corner');
      assert.ok(t.every(([tx, ty]) => free(tx, ty)));
      // the landward end lies QUAY_GAP (1) or 2 tiles of water off the land
      const inner = dir.dx + dir.dy > 0 ? t[0] : t[t.length - 1];
      assert.ok(!land(inner[0] - dir.dx, inner[1] - dir.dy), `face ${face}: ${x.id} a tile off the edge`);
      assert.ok(land(inner[0] - 2 * dir.dx, inner[1] - 2 * dir.dy) || land(inner[0] - 3 * dir.dx, inner[1] - 3 * dir.dy), `face ${face}: ${x.id} moors off the edge`);
    }
  }
});

test('buildVenues: a VenueDef quay replaces the plan berths; taken tiles keep two venues apart; no quay, no change', () => {
  const grid = new WorldGrid({ ox: 0, oy: 0, w: 20, h: 12 });
  for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) grid.set('terrain', x, y, y <= 1 ? 2 : 1);
  const mod = { terrain: { classes: [{ code: 1, name: 'water', water: true }, { code: 2, name: 'land' }] },
    venues: { slip: { level: () => 1, plan: () => ({ objects: [], nodes: {}, berths: [{ id: 'x', tx: 5, ty: 9, face: 1 }] }), quay: { reach: 6, rows: 1 } },
      plain: { level: () => 1, plan: () => ({ objects: [], nodes: {}, berths: [{ id: 'x', tx: 15, ty: 9, face: 1 }] }) } } };
  const sites = { venues: { a: { kind: 'slip', rect: { x: 5, y: 2, w: 2, h: 2 }, anchor: { tx: 5, ty: 1 } },
    b: { kind: 'slip', rect: { x: 9, y: 2, w: 2, h: 2 }, anchor: { tx: 9, ty: 1 } },
    c: { kind: 'plain', rect: { x: 15, y: 2, w: 2, h: 2 }, anchor: { tx: 15, ty: 1 } } } };
  const { venues } = buildVenues({ grid, objects: new ObjectStore() }, sites, { prs: [] }, mod, {}, {}, { seed: 1 });
  assert.ok(venues.a.berths.every(b => /^q0\./.test(b.id) && b.ty === 3), 'a tile of water between the bays and the land (row 1)');
  assert.deepEqual(venues.c.berths.map(b => b.id), ['x'], 'a def without quay keeps its plan berths');
  const tiles = new Set();
  for (const v of [venues.a, venues.b]) for (const b of v.berths) for (const [x, y] of bayTiles(b)) { assert.ok(!tiles.has(key(x, y)), 'no two bays share a tile'); tiles.add(key(x, y)); }
  assert.ok(venues.b.berths.length > 0 && venues.b.berths.length < venues.a.berths.length, 'b keeps off the bays a took');
});

// ---- the island layout with a cyberpunk island (matthxie.cyberpunk declares art.craft.quay for the jetty)

const ISLANDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'adapters/switchboard/fixtures/islands/islands-ships.json'), 'utf8'));
async function islands(worlds, ships) {
  const { default: adapters } = await import('../../adapters/index.js');
  const snap = viewToSource(adapters.switchboard.toSnapshot({ ...ISLANDS, prs: { ...ISLANDS.prs, cal: [] }, worlds }, { now: ISLANDS.now, islands: true, worlds }));
  // past the adapter's per-island cap: a host may send any number of open PRs
  snap.dock ||= { loading: [], sailed: [] };
  for (let i = 0; i < ships; i++) snap.dock.loading.push({ id: 300 + i, agentId: 'sb:cal:cal-api-pass' });
  const { input } = toWorldInput(makeView(snap, { now: snap.now }), { seed: 7, features: ['prs.loading'] });
  const mod = resolveMod(), persisted = { v: 1, seed: 7, blocks: {}, lots: {} };
  const world = buildWorld(input, persisted, { mod, now: snap.now, seed: 7 });
  return { world, input, mod, persisted, asg: venueAssignments(world, input, mod, persisted, {}) };
}
const jettyOf = (w, owner) => Object.values(w.venues).find(v => v.kind === 'jetty' && v.owner === owner);

test('islands: a cyberpunk island moors 0, 1, 6 and 20 hulls in bays along its edge; the others keep the fantasy jetty', async () => {
  const fantasy = await islands({}, 6);
  const water = new Set(fantasy.mod.terrain.classes.filter(c => c.water).map(c => c.code));
  for (const n of [0, 1, 6, 20]) {
    const { world, asg } = await islands({ cal: 'matthxie.cyberpunk' }, n);
    const g = world.grid, v = jettyOf(world, 'cal');
    assert.ok(v.berths.length >= Math.max(n, 20), `${v.berths.length} berths`);
    assert.ok(v.berths.every(b => /^q\d\./.test(b.id)));
    const held = Object.values(asg.prs).filter(p => p.venue === v.id);
    assert.equal(held.length, n, `${n} ships, each with a berth`);
    // on free water: no land, deck, road or object; no two bays on one tile
    const objTiles = new Set();
    for (const o of world.objects.values()) for (let j = 0; j < (o.h || 1); j++) for (let i = 0; i < (o.w || 1); i++) objTiles.add(key(o.tx + i, o.ty + j));
    const seen = new Set();
    for (const b of v.berths) for (const [x, y] of bayTiles(b)) {
      assert.ok(g.inBounds(x, y) && water.has(g.get('terrain', x, y)) && g.get('ground', x, y) === 0 && g.get('road', x, y) === 0 && !objTiles.has(key(x, y)), `${b.id} on open water`);
      assert.ok(!seen.has(key(x, y)), `${b.id} overlaps another bay`); seen.add(key(x, y));
    }
    // row 0 (this world moors alongside: along) is one straight line a tile or more of water off the land, the bays along
    // the edge (the jetty's sea is +y, so they run along x), every column meeting the land
    const row0 = v.berths.filter(b => b.id.startsWith('q0.'));
    assert.ok(row0.length >= 4);
    assert.equal(new Set(row0.map(b => b.ty)).size, 1, 'one straight row');
    for (const b of row0) {
      assert.equal(b.face, 0);
      for (let i = 0; i < BAY_SPAN; i++) {
        assert.ok(water.has(g.get('terrain', b.tx + i, b.ty - 1)), `${b.id}: water between it and the edge`);
        let y = b.ty - 2;
        while (y > b.ty - 10 && water.has(g.get('terrain', b.tx + i, y))) y--;
        assert.ok(!water.has(g.get('terrain', b.tx + i, y)), `${b.id} off the edge`);
      }
    }
    // the other islands: the fantasy jetty, berth for berth
    for (const owner of ['ana', 'ben']) assert.deepEqual(jettyOf(world, owner).berths, jettyOf(fantasy.world, owner).berths, owner);
  }
});

test('islands: quay berths are deterministic and leave the layout tile for tile as fantasy (no layout draw)', async () => {
  const a = await islands({ cal: 'matthxie.cyberpunk' }, 6), b = await islands({ cal: 'matthxie.cyberpunk' }, 6), f = await islands({}, 6);
  assert.deepEqual(jettyOf(a.world, 'cal').berths, jettyOf(b.world, 'cal').berths);
  assert.deepEqual(a.asg, b.asg);
  assert.deepEqual(layoutOf(a.world), layoutOf(f.world));
  assert.equal(resolveMod('matthxie.cyberpunk').layoutId, resolveMod('agentville.fantasy').layoutId);
});

test('islands: a hull casting off a quay bay backs into a lane no bay holds, all the way out past the last row', async () => {
  const { berthSide, seaward } = await import('../../worlds/agentville.fantasy/ambient/ship.js');
  const { world } = await islands({ cal: 'matthxie.cyberpunk' }, 20);
  const v = jettyOf(world, 'cal'), dir = seaward(v);
  assert.deepEqual(dir, { dx: 0, dy: 1 });
  const bays = new Set(v.berths.flatMap(b => bayTiles(b).map(t => key(...t))));
  for (const b of v.berths) {
    // a bay alongside (facing along the edge, here 0) backs out to the lane beside its own bay (ship.js castOff)
    const { side } = berthSide(world, v, b), lane = b.face & 1 ? b.tx + side : b.tx + 1 + side * 2;
    for (let y = b.ty; y < world.grid.oy + world.grid.h; y++) assert.ok(!bays.has(key(lane, y)), `${b.id}: lane ${lane} blocked at ${y}`);
  }
});
