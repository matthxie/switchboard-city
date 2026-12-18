import '../tools/test-support/ensure-mods-index.mjs';
// Compat: contract 1.3 adds the optional projects[].label (the text of a project's sign). A snapshot without it (every
// frozen fixture) has no label key in its view; with labels, the WorldInput and the world are the same as without.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toSnapshotView, validateSnapshot } from '../contract/index.js';
import { toWorldInput, resolveMod } from '../engine/index.js';
import { FIXTURES, buildFixture, readFixture, layoutOf, lookOf, digest } from '../tools/test-support/skin-sig.mjs';

const labelled = fx => ({ ...fx, projects: (fx.projects || []).map((p, i) => ({ ...p, label: `Fake Isle ${i}` })) });

test('contract 1.3: label is optional; no frozen fixture has one, and their views have no label key', () => {
  for (const name of FIXTURES) {
    const fx = readFixture(name);
    assert.ok((fx.projects || []).every(p => !('label' in p)), `${name}: the frozen fixtures predate label`);
    assert.ok(toSnapshotView(fx).projects.every(p => !('label' in p)), `${name}: no label key in the view`);
  }
  assert.deepEqual(validateSnapshot({ agents: [], projects: [{ name: 'p', label: 'Fake Isle' }] }), { ok: true, errors: [] });
  assert.equal(validateSnapshot({ agents: [], projects: [{ name: 'p', label: 3 }] }).ok, false);
});

test('contract 1.3: a label changes neither the WorldInput nor the world (every frozen fixture)', () => {
  const mod = resolveMod('agentville.fantasy');
  for (const name of FIXTURES) {
    const fx = readFixture(name);
    if (!(fx.projects || []).length) continue;
    const a = toWorldInput(toSnapshotView(fx), { seed: 7 }).input, b = toWorldInput(toSnapshotView(labelled(fx)), { seed: 7 }).input;
    assert.deepEqual(b, a, `${name}: WorldInput`);
    const wa = buildFixture(name, { mod }), wb = buildFixture(name, { mod, edit: labelled });
    assert.equal(digest(layoutOf(wb)), digest(layoutOf(wa)), `${name}: layout`);
    assert.equal(digest(lookOf(wb)), digest(lookOf(wa)), `${name}: look`);
  }
});
