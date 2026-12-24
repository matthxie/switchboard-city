// agentville.frost is a skin-only world: its skin has no lint and it lays out exactly like agentville.fantasy (docs/skins.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../../../engine/index.js';
import { buildWorldFor } from '../../../tools/test-support/plugin-harness.mjs';
import { layoutOf } from '../../../tools/test-support/skin-sig.mjs';

test('agentville.frost: the sea round the map has the colour of the island\'s own water, so no edge shows between them', () => {
  const { sea, ground } = resolveMod('agentville.frost').skin;
  assert.equal(sea, ground.water.deep);
});

test('agentville.frost: the skin has no lint, and the world lays out exactly like agentville.fantasy', async () => {
  const mod = resolveMod('agentville.frost'), parent = resolveMod('agentville.fantasy');
  assert.equal(mod.id, 'agentville.frost', 'the world is not registered: run npm run plugins');
  assert.deepEqual(mod.lint.map(l => l.reason), [], 'fix these in skin.js');
  assert.equal(mod.layoutId, parent.layoutId, 'not skin-only: index.js may declare only id, name, version, apiVersion, extends, skin and the parent features');
  for (const name of ['citydemo', 'six-styles']) assert.deepEqual(layoutOf(await buildWorldFor(name, mod)), layoutOf(await buildWorldFor(name, parent)), name);
});
