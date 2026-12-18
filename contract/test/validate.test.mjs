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
