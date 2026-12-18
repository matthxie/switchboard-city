// The art kit seam (engine/mod/kit/art.js): off by default, look only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../index.js';
import { FEATURES } from '../mod/api.js';
import { lintArt, artOf } from '../mod/kit/art.js';
import { buildWorldFor } from '../../tools/test-support/plugin-harness.mjs';
import { layoutOf } from '../../tools/test-support/skin-sig.mjs';

const mod = (o = {}) => ({ extent: () => [-1, -1, 1, 1], draw() {}, ...o });

test('the art features are advertised', () => {
  for (const f of ['art.kit', 'art.emissive', 'art.movers']) assert.ok(FEATURES.includes(f), f);
});

test('a world without art has none: the default worlds resolve art null', () => {
  for (const id of ['agentville.base', 'agentville.fantasy', 'agentville.dusk']) assert.equal(resolveMod(id).art, null, id);
});

test('lintArt says what is wrong and never throws', () => {
  assert.deepEqual(lintArt(undefined, 'a.b'), []);
  assert.equal(lintArt(5, 'a.b').length, 1);
  const ok = { buildings: { t: mod() }, props: { p: mod() }, models: { cottage: ['t'], tree: 'p', skiff: '', hall: () => 't' }, site: 't', craft: { berth: mod() }, decor: () => [], movers: () => [] };
  assert.deepEqual(lintArt(ok, 'a.b'), []);
  const bad = lintArt({ buildings: { t: {} }, models: { tree: 'nope' }, site: 'x', craft: { berth: {} }, decor: 1 }, 'a.b').map(l => l.reason).join('\n');
  for (const s of ['art.buildings.t', 'art.models.tree', 'art.site', 'art.craft.berth', 'art.decor']) assert.ok(bad.includes(s), s);
});

test('artOf takes the nearest world in the chain', () => {
  const a = { id: 'x.a', art: { props: {} } }, b = { id: 'x.b', art: { buildings: {} } };
  assert.equal(artOf([a, b]).owner, 'x.a');
  assert.equal(artOf([{ id: 'x.c' }, b]).owner, 'x.b');
  assert.equal(artOf([{ id: 'x.c' }]), null);
});

test('a world that adds a skin and art lays out exactly like its parent', async () => {
  const w = resolveMod('matthxie.cyberpunk'), p = resolveMod('agentville.fantasy');
  assert.ok(w.art, 'the cyberpunk world has an art kit');
  assert.equal(w.layoutId, p.layoutId);
  assert.deepEqual(layoutOf(await buildWorldFor('citydemo', w)), layoutOf(await buildWorldFor('citydemo', p)));
});
