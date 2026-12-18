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
