// The boundary check: a source that passes validateSnapshot must build a view; one that fails throws a SnapshotError.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSnapshot, toSnapshotView, SnapshotError } from '../index.js';

const throwsSnapshotError = (src, path) => assert.throws(() => toSnapshotView(src, { now: 0 }), e => {
  assert.ok(e instanceof SnapshotError, `expected a SnapshotError, got ${e?.name}: ${e?.message}`);
  assert.ok(e.errors.some(l => l.startsWith(`${path}:`)), `no error names ${path}: ${e.errors.join(' | ')}`);
  return true;
});

test('a non-object element of agents[].prs, everyone or projects[].prs is a SnapshotError naming the path', () => {
  for (const bad of [null, 7, 'x', []]) {
    throwsSnapshotError({ agents: [{ id: 'a', prs: [{ id: '1' }, bad] }] }, 'agents[0].prs[1]');
    throwsSnapshotError({ agents: [], everyone: [{ id: 'a' }, bad] }, 'everyone[1]');
    throwsSnapshotError({ agents: [], everyone: [{ id: 'a', prs: [bad] }] }, 'everyone[0].prs[0]');
    throwsSnapshotError({ agents: [], projects: [{ name: 'p', prs: [bad] }] }, 'projects[0].prs[0]');
  }
});

test('object elements in prs and everyone still pass', () => {
  const src = { agents: [{ id: 'a', project: 'p', prs: [{ id: 1 }] }], everyone: [{ id: 'a' }, { id: 'b', prs: [] }],
    projects: [{ name: 'p', prs: [{ id: '1', live: true }] }] };
  assert.deepEqual(validateSnapshot(src), { ok: true, errors: [] });
  assert.doesNotThrow(() => toSnapshotView(src, { now: 0 }));
});

test('a SnapshotView from a newer contract major is a SnapshotError, not relabelled', async () => {
  const { SNAPSHOT_VERSION } = await import('../version.js');
  const view = v => ({ v, now: 0, agents: [], byId: new Map(), quiet: [], projects: [], dock: null });
  assert.throws(() => toSnapshotView(view(SNAPSHOT_VERSION + 1)), e => e instanceof SnapshotError && /^v: /.test(e.errors[0]) && /Upgrade/.test(e.errors[0]));
  assert.equal(toSnapshotView(view(SNAPSHOT_VERSION)).v, SNAPSHOT_VERSION);
  assert.equal(toSnapshotView(view(undefined)).v, SNAPSHOT_VERSION);
});

test('contract 1.2: agents[].needsYou is an optional boolean, copied into the view', async () => {
  const { CONTRACT_VERSION, SNAPSHOT_MINOR } = await import('../version.js');
  assert.equal(SNAPSHOT_MINOR, 4);   // 1.4 added places
  assert.equal(CONTRACT_VERSION, '1.4.0');
  const src = { agents: [{ id: 'a', bucket: 'waiting', needsYou: true }, { id: 'b' }] };
  assert.deepEqual(validateSnapshot(src), { ok: true, errors: [] });
  const view = toSnapshotView(src, { now: 0 });
  assert.equal(view.byId.get('a').needsYou, true);
  assert.ok(!('needsYou' in view.byId.get('b')));
  const bad = validateSnapshot({ agents: [{ id: 'a', needsYou: 'yes' }] });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /^agents\[0\]\.needsYou: expected a boolean/);
});

test("contract 1.3: layout is 'apart' or 'shared', optional; the view carries it only when it is 'apart'", () => {
  for (const layout of ['apart', 'shared', undefined, null]) assert.deepEqual(validateSnapshot({ agents: [], layout }), { ok: true, errors: [] }, String(layout));
  for (const layout of ['islands', 1, true]) {
    const r = validateSnapshot({ agents: [], layout });
    assert.equal(r.ok, false);
    assert.match(r.errors[0], /^layout: expected 'apart' or 'shared'/);
  }
  assert.equal(toSnapshotView({ agents: [], layout: 'apart' }, { now: 0 }).layout, 'apart');
  assert.equal('layout' in toSnapshotView({ agents: [], layout: 'shared' }, { now: 0 }), false);
  assert.equal('layout' in toSnapshotView({ agents: [] }, { now: 0 }), false);
});
