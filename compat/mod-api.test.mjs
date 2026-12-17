// Compat (a): '#agentville/mod' still offers everything Agentville's mod API offered at 6e6919c, with the same version and features.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as pub from '#agentville/mod';
import { API_VERSION, FEATURES, MOD_CODE_MAX, MOD1_HOOKS } from '#agentville/mod';

// web/src/engine/mod/public.js at 6e6919c, name for name.
const ORIGINAL_EXPORTS = ['API_VERSION', 'MOD_CODE_MAX', 'FEATURES', 'MOD1_HOOKS', 'hash', 'ROAD', 'LAYOUT_GROUND', 'LOT',
  'createRaster', 'routeOnRaster', 'noise', 'flood4', 'distance4', 'rectsBounds', 'near', 'inRect', 'checkClasses', 'classByName'];
const ORIGINAL_FEATURES = ['layout', 'terrain.classes', 'scatter.at', 'represent.pr', 'represent.project', 'venues', 'persist', 'prs.loading'];

test("'#agentville/mod' exports at least every name of the original public.js", () => {
  const missing = ORIGINAL_EXPORTS.filter(n => !(n in pub) || pub[n] === undefined);
  assert.deepEqual(missing, [], `missing from #agentville/mod: ${missing.join(', ')}`);
});

test('API_VERSION and MOD_CODE_MAX are unchanged', () => {
  assert.equal(API_VERSION, 1);
  assert.equal(MOD_CODE_MAX, 199);
});

test('FEATURES lists every original feature (new ones may be added after them)', () => {
  assert.ok(Object.isFrozen(FEATURES));
  for (const f of ORIGINAL_FEATURES) assert.ok(FEATURES.includes(f), `feature ${f} is gone`);
  assert.deepEqual(FEATURES.slice(0, ORIGINAL_FEATURES.length), ORIGINAL_FEATURES, 'the original features keep their order');
});

test('the original hook list is a prefix of MOD1_HOOKS; the kit still works', () => {
  assert.deepEqual(MOD1_HOOKS, ['growth', 'tier', 'capacity', 'lots', 'crowns', 'planSettlement', 'style', 'layout', 'scatter']);
  assert.equal(typeof pub.hash('x'), 'number');
  assert.equal(pub.near({ x: 0, y: 0, w: 2, h: 2 }, { x: 3, y: 0, w: 2, h: 2 }, 2), true);
  assert.equal(pub.near({ x: 0, y: 0, w: 2, h: 2 }, { x: 9, y: 0, w: 2, h: 2 }, 2), false);
  assert.equal(pub.inRect({ x: 0, y: 0, w: 2, h: 2 }, 1, 1), true);
  assert.deepEqual(pub.rectsBounds([{ x: 0, y: 0, w: 2, h: 2 }, { x: 5, y: 1, w: 1, h: 1 }]), { x0: 0, y0: 0, x1: 6, y1: 2 });
});
