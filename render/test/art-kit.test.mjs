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

