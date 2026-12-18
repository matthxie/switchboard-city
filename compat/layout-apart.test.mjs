import '../tools/test-support/ensure-mods-index.mjs';
// Compat: contract 1.3 adds the optional top-level `layout`. A snapshot without it (every 1.2 snapshot) gets the same
// view, the same WorldInput and the same world as before; `layout: 'shared'` is the same as leaving it out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toSnapshotView, validateSnapshot, SNAPSHOT_MINOR } from '../contract/index.js';
import { toWorldInput, resolveMod } from '../engine/index.js';
import { FIXTURES, buildFixture, readFixture, layoutOf, lookOf, digest } from '../tools/test-support/skin-sig.mjs';

test('contract 1.3: layout is optional; a 1.2 snapshot has no layout in its view or its WorldInput', () => {
  assert.equal(SNAPSHOT_MINOR, 3);
  for (const name of FIXTURES) {
    const fx = readFixture(name);
    assert.equal('layout' in fx, false, `${name}: the frozen fixtures predate layout`);
    const view = toSnapshotView(fx);
    assert.equal('layout' in view, false, `${name}: no layout key in the view`);
    assert.equal('layout' in toWorldInput(view, { seed: 7 }).input, false, `${name}: no layout key in the WorldInput`);
  }
  assert.deepEqual(validateSnapshot({ agents: [], layout: 'shared' }), { ok: true, errors: [] });
});

test("contract 1.3: layout 'shared' builds exactly what no layout builds (every frozen fixture)", () => {
  const mod = resolveMod('agentville.fantasy');
  for (const name of FIXTURES) {
    const a = buildFixture(name, { mod }), b = buildFixture(name, { mod, edit: fx => ({ ...fx, layout: 'shared' }) });
    assert.equal(digest(layoutOf(b)), digest(layoutOf(a)), `${name}: layout`);
    assert.equal(digest(lookOf(b)), digest(lookOf(a)), `${name}: look`);
  }
});
