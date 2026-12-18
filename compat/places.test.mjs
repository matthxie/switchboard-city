import '../tools/test-support/ensure-mods-index.mjs';
// Compat: contract 1.4 adds the optional top-level `places` (with layout 'apart'). A 1.3 snapshot (no places) gets no
// places key in its view or WorldInput, and builds the same world as a 1.4 snapshot whose places are the projects on
// show; places without layout 'apart' are dropped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toSnapshotView, validateSnapshot, SNAPSHOT_MINOR } from '../contract/index.js';
import { toWorldInput, resolveMod } from '../engine/index.js';
import { buildWorld } from '../engine/world/build.js';

const NOW = 1_794_500_000_000;
const src = (extra = {}) => ({
  now: NOW, layout: 'apart', dock: null,
  agents: ['ana', 'ben', 'cal'].flatMap((p, k) => Array.from({ length: 2 + k }, (_, i) => ({ id: `${p}:${i}`, name: `${p}-${i}`, project: p, bucket: 'building', lastActivityAt: NOW - i * 6e4 }))),
  projects: ['ana', 'ben', 'cal'].map(name => ({ name, prs: [] })), ...extra,
});
const build = s => { const { input, serverId } = toWorldInput(toSnapshotView(s), { seed: 1, salt: 'c' });
  return buildWorld(input, { seed: 1, blocks: {}, lots: {} }, { mod: resolveMod('agentville.fantasy'), now: NOW, seed: 1, serverId }); };
const areas = w => w.villages.map(v => [v.name, v.area]);

test('contract 1.4: places is optional; a 1.3 snapshot has no places in its view or WorldInput', () => {
  assert.ok(SNAPSHOT_MINOR >= 4);
  const view = toSnapshotView(src());
  assert.equal('places' in view, false);
  assert.equal('places' in toWorldInput(view, { seed: 1 }).input, false);
  assert.equal('places' in toSnapshotView({ ...src({ places: ['ana'] }), layout: undefined }), false, 'only with layout apart');
  assert.deepEqual(validateSnapshot(src({ places: ['ben', 'ana', 'ana'] })), { ok: true, errors: [] });
  assert.deepEqual(toSnapshotView(src({ places: ['ben', 'ana', 'ana'] })).places, ['ana', 'ben'], 'sorted, unique');
  assert.equal(validateSnapshot(src({ places: [3] })).ok, false);
});

test('contract 1.4: a 1.3 snapshot builds the same islands as one whose places are the projects on show', () => {
  assert.deepEqual(areas(build(src({ places: ['ana', 'ben', 'cal'] }))), areas(build(src())));
});
