// Moored hulls lie on open water: every hull and its bay on water tiles, clear of land, the quay decor and any static
// object, with a one-tile ring of open water round a quay bay (engine/world/quay.js QUAY_GAP), and drawn there (the bay
// actor, the mooring point, the hull sprite) in front of every quay piece it overlaps. On matthxie.cyberpunk (quay
// berths) and agentville.fantasy (its jetty plan, unchanged), for 1, 6 and 20 hulls.
import '../../tools/test-support/ensure-mods-index.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bayTiles, seawardOf, QUAY_GAP } from '../world/quay.js';
import { venueAssignments } from '../world/venue.js';
import { makeView } from '../../contract/index.js';
import { toWorldInput, resolveMod, toScreen } from '../index.js';
import { buildWorld } from '../world/build.js';
import { createArtKit } from '../../render/art-kit.js';
import { setCanvasFactory } from '../../render/art/raster.js';
import { ROOT, viewToSource } from '../../tools/test-support/plugin-harness.mjs';

const { mooring } = await import('../../worlds/agentville.fantasy/ambient/ship.js');
const key = (x, y) => `${x},${y}`;
// node has no canvas: the hull frames need only their sizes and pivots
const img = (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h });
const ctx2d = (w, h) => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? () => img(w, h) : k === 'createImageData' ? (a, b) => img(a, b) : () => ({ addColorStop() {} })) });
setCanvasFactory((w, h) => { const g = ctx2d(w, h); return { width: w, height: h, getContext: () => g }; });
const ISLANDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'adapters/switchboard/fixtures/islands/islands-ships.json'), 'utf8'));

async function islands(worlds, ships) {
  const { default: adapters } = await import('../../adapters/index.js');
  const snap = viewToSource(adapters.switchboard.toSnapshot({ ...ISLANDS, prs: { ...ISLANDS.prs, cal: [] }, worlds }, { now: ISLANDS.now, islands: true, worlds }));
  // past the adapter's per-island cap (MAX_SHIPS): a host may send any number of open PRs
  snap.dock ||= { loading: [], sailed: [] };
  for (let i = 0; i < ships; i++) snap.dock.loading.push({ id: 300 + i, agentId: 'sb:cal:cal-api-pass' });
  const { input } = toWorldInput(makeView(snap, { now: snap.now }), { seed: 7, features: ['prs.loading'] });
  const mod = resolveMod(), persisted = { v: 1, seed: 7, blocks: {}, lots: {} };
  const world = buildWorld(input, persisted, { mod, now: snap.now, seed: 7 });
  const asg = venueAssignments(world, input, mod, persisted, {});
  const water = new Set(mod.terrain.classes.filter(c => c.water).map(c => c.code));
  const isWater = (x, y) => world.grid.inBounds(x, y) && water.has(world.grid.get('terrain', x, y));
  const kit = createArtKit({ world, mod, resolve: resolveMod });
  // the quay and everything static: the port decor (quay tiles, gantries, stacks) and every world object
  const decor = kit ? kit.decor() : [], quay = new Set(), held = new Map();
  for (const o of [...decor, ...world.objects.values()]) for (let j = 0; j < (o.h || 1); j++) for (let i = 0; i < (o.w || 1); i++) {
    held.set(key(o.tx + i, o.ty + j), o);
    if (String(o.model).endsWith('/quay')) quay.add(key(o.tx + i, o.ty + j));
  }
  return { world, asg, kit, decor, quay, held, isWater };
}
const ringOf = tiles => {
  const own = new Set(tiles.map(t => key(...t))), out = new Set();
  for (const [x, y] of tiles) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!own.has(key(x + i, y + j))) out.add(key(x + i, y + j));
  return [...out].map(k => k.split(',').map(Number));
};
const heldAt = (s, owner) => Object.entries(s.asg.prs).filter(([, b]) => s.world.venues[b.venue]?.owner === owner);

for (const n of [1, 6, 20]) {
  test(`matthxie.cyberpunk, ${n} hulls: every hull and its bay on open water, a tile clear of land, quay and objects`, async () => {
    const s = await islands({ cal: 'matthxie.cyberpunk' }, n);
    const ven = Object.values(s.world.venues).find(v => v.kind === 'jetty' && v.owner === 'cal'), byId = new Map(ven.berths.map(b => [b.id, b]));
    const held = heldAt(s, 'cal');
    assert.equal(held.length, n);
    assert.ok(s.quay.size > 0, 'the port draws its quay');
    for (const [pr, b] of held) {
      // the PR's berth (describe() reports these tx, ty, face) is the venue's berth of that id
      const vb = byId.get(b.berth);
      assert.deepEqual([b.tx, b.ty, b.face], [vb.tx, vb.ty, vb.face], `${pr}: berth as the venue has it`);
      const foot = bayTiles(b);
      for (const [x, y] of foot) {
        assert.ok(s.isWater(x, y), `${pr} ${b.berth}: ${x},${y} is water`);
        assert.ok(!s.held.has(key(x, y)) && s.world.grid.get('ground', x, y) === 0, `${pr} ${b.berth}: ${x},${y} is open (no quay, deck or object)`);
      }
      for (const [x, y] of ringOf(foot)) {
        assert.ok(s.isWater(x, y) && !s.quay.has(key(x, y)) && !s.held.has(key(x, y)), `${pr} ${b.berth}: a tile of open water between the hull and ${x},${y}`);
      }
      // one full tile out: QUAY_GAP tiles of water between the bay's landward side and the edge (a bay alongside: every
      // tile of it; else its landward end)
      const sea = seawardOf({ tx: ven.tx, ty: ven.ty }, ven.rect), d = [sea.dx, sea.dy];
      const alongside = (b.face & 1) === (sea.dy ? 0 : 1), inner = alongside ? foot : [d[0] + d[1] > 0 ? foot[0] : foot[2]];
      for (const t of inner) for (let k = 1; k <= QUAY_GAP; k++) assert.ok(s.isWater(t[0] - d[0] * k, t[1] - d[1] * k), `${pr}: the gap to the quay`);
      // the hull lies on the bay's middle tile (the sim's mooring point), its keel inside the bay
      const m = mooring({ ...b, berthFace: b.face });
      assert.deepEqual([Math.floor(m.x), Math.floor(m.y)], foot[1], `${pr}: moored on the bay middle`);
      const f = s.kit.frame({ kind: 'token', id: `t:${pr}`, item: pr, x: m.x, y: m.y, face: b.face }, false, false);
      assert.ok(f && f.len <= 3, 'a hull frame of at most the bay length');
      const along = b.face & 1 ? m.y : m.x, lo = b.face & 1 ? b.ty : b.tx;
      assert.ok(along - f.len / 2 >= lo && along + f.len / 2 <= lo + 3, `${pr}: the keel inside its bay`);
      // drawn in front of every quay piece its sprite overlaps (quay depth = its tile's north corner x + y, the hull's
      // = floor(x + y - 1): render/slice.js, render/depth.js feetKey)
      const hp = toScreen(m.x, m.y), hx0 = hp.sx - f.pivot.x, hy0 = hp.sy - f.pivot.y, hx1 = hx0 + f.img.width, hy1 = hy0 + f.img.height;
      for (const q of s.quay) {
        const [qx, qy] = q.split(',').map(Number), c = toScreen(qx + 0.5, qy + 0.5);
        if (c.sx + 20 < hx0 || c.sx - 19 > hx1 || c.sy + 24 < hy0 || c.sy - 10 > hy1) continue;
        assert.ok(qx + qy < Math.floor(m.x + m.y - 1), `${pr}: quay ${q} overlaps the hull and sorts before it`);
      }
    }
    // the bay actors stand on their berth tiles
    const bays = s.kit.withMovers({ t: 0, actors: [], berths: s.asg.prs }).actors.filter(a => a.berthArt);
    assert.equal(bays.length, n);
    const tiles = new Set(held.map(([, b]) => key(b.tx, b.ty)));
    for (const a of bays) assert.ok(tiles.has(key(Math.floor(a.x), Math.floor(a.y))), `${a.id} on its berth tile`);
  });

  test(`agentville.fantasy, ${n} hulls: every hull on water, clear of land and objects; the jetty-head berth lies at the shore`, async () => {
    const s = await islands({}, n);
    for (const owner of ['ana', 'ben', 'cal']) {
      for (const [pr, b] of heldAt(s, owner)) {
        const foot = bayTiles(b);
        for (const [x, y] of foot) assert.ok(s.isWater(x, y) && !s.held.has(key(x, y)), `${owner} ${pr} ${b.berth}: ${x},${y} open water`);
        // the berth beside the jetty head (jw) has the shore in its ring; a pier berth may too where the cove is narrow
        if (b.berth === 'jw') assert.ok(ringOf(foot).some(([x, y]) => !s.isWater(x, y)), `${owner} ${pr} jw: ring touches land`);
      }
    }
  });
}
