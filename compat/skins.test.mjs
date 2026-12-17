// Compat: skins (contract 1.1, docs/skins.md) are additive. A 1.0 snapshot (no project.world) builds exactly as it did
// before skins existed, and a project.world the village does not know falls back to the village's own skin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSnapshot, toSnapshotView, SNAPSHOT_VERSION, SNAPSHOT_MINOR, CONTRACT_VERSION } from '../contract/index.js';
import { resolveMod } from '../engine/index.js';
import { FIXTURES, buildFixture, readFixture, layoutOf, lookOf, digest } from '../tools/test-support/skin-sig.mjs';

// digest(layoutOf(world)), digest(lookOf(world)) of each 1.0 fixture built with agentville.fantasy (seed 7), taken from
// this package at bb58e9b, the commit before skins. The grid, objects, blocks, styles and sprite keys must not move.
const BEFORE = {
  busy: ['7ae648ae0701dd36', '85c44923b668a9f2'], 'city-cap': ['d8062e5d2fa3419e', '5f9b189b5720443d'],
  citydemo: ['61586fd60bf48bad', '30d4a7a93a0db8d5'], harbour: ['677f3f7f51bddb6d', 'f313178846fa9068'],
  'harbour-10': ['677f3f7f51bddb6d', 'f313178846fa9068'], 'harbour-3': ['677f3f7f51bddb6d', 'f313178846fa9068'],
  'harbour-6': ['677f3f7f51bddb6d', 'f313178846fa9068'], 'harbour-few': ['42ef537e45ea3a5b', '6c5992d1eadedb3d'],
  'harbour-mix': ['d226a92db0d51ee4', '1b9a97b023e7c55a'], 'sequence-50': ['3875d9d210fd8c32', '0bad47d8d13f2888'],
  'six-styles': ['e13bf61b7ca79f0a', '0dd0ef138d364fd6'], stress: ['84e0ae9c0703e13a', '5953c0ceb8b379fb'],
};
const hasWorld = fx => (fx.projects || []).some(p => p.world != null) || (fx.frames || []).some(f => (f.projects || []).some(p => p.world != null));

test('contract version: the shape major stays 1, the minor is 1 (1.1.0)', () => {
  assert.equal(SNAPSHOT_VERSION, 1);
  assert.equal(SNAPSHOT_MINOR, 1);
  assert.equal(CONTRACT_VERSION, '1.1.0');
});

test('every 1.0 fixture (no project.world) builds exactly as before skins', () => {
  const mod = resolveMod('agentville.fantasy');
  const v10 = FIXTURES.filter(n => !hasWorld(readFixture(n)));
  assert.deepEqual(v10, Object.keys(BEFORE).sort(), 'a new 1.0 fixture needs its digests here (from the commit before skins)');
  for (const name of v10) {
    const w = buildFixture(name, { mod });
    assert.deepEqual([digest(layoutOf(w)), digest(lookOf(w))], BEFORE[name], `${name}: the build changed`);
    assert.ok(w.villages.every(v => !('skinWorld' in v)), `${name}: no village names a skin world`);
  }
});

test('project.world: a string is kept, an unknown world falls back to the village skin, a bad value says what to send', () => {
  const fx = readFixture('six-styles');
  const unknown = { ...fx, projects: fx.projects.map(p => ({ ...p, world: 'acme.nowhere' })) };
  assert.deepEqual(validateSnapshot(unknown), { ok: true, errors: [] });
  assert.ok(toSnapshotView(unknown).projects.every(p => p.world === 'acme.nowhere'), 'the view keeps the id');
  const mod = resolveMod('agentville.fantasy');
  const a = buildFixture('six-styles', { mod }), b = buildFixture('six-styles', { mod, edit: f => ({ ...f, projects: f.projects.map(p => ({ ...p, world: 'acme.nowhere' })) }) });
  assert.deepEqual(layoutOf(b), layoutOf(a));
  assert.deepEqual(lookOf(b), lookOf(a), 'an unknown world draws exactly like no world');
  const bad = validateSnapshot({ ...fx, projects: [{ ...fx.projects[0], world: 7 }] });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join('\n'), /projects\[0\]\.world: expected a world id string like 'agentville\.dusk', got 7\. Leave it out/);
});
