// fixtures/factories.js: the builders give valid, deterministic snapshots. Second consumer: the headless render page
// reads the same shape (tools/render), and the contract reads it here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSnapshot, toSnapshotView } from '../../contract/index.js';
import { agent, project, crew, snapshot, NOW } from '../../fixtures/factories.js';

test('agent and project: defaults, overrides, no shared state', () => {
  const a = agent({ id: 'x', bucket: 'resting' });
  assert.equal(a.id, 'x');
  assert.equal(a.bucket, 'resting');
  assert.equal(a.live, false);
  assert.deepEqual(agent({ id: 'x', bucket: 'resting' }), a);
  assert.notEqual(agent().prs, agent().prs);
  assert.equal(project('p', { agentsEver: 9 }).agentsEver, 9);
});

test('crew: a boss, leads under it, subs under each lead, loose agents', () => {
  const c = crew('amber', { leads: 2, subs: 3, flat: 2 });
  assert.equal(c.length, 1 + 2 + 6 + 2);
  const by = Object.fromEntries(c.map(a => [a.id, a]));
  assert.equal(by['amber:boss'].parentId, null);
  assert.equal(by['amber:lead2'].parentId, 'amber:boss');
  assert.equal(by['amber:sub2.3'].parentId, 'amber:lead2');
  assert.equal(by['amber:solo1'].parentId, null);
  assert.equal(new Set(c.map(a => a.id)).size, c.length);
  assert.ok(crew('p', { bucket: 'waiting' }).every(a => a.bucket === 'waiting' && a.project === 'p'));
  assert.equal(crew('p', { leads: 0, subs: 0 }).length, 1);
});

test('snapshot: passes validateSnapshot, is deterministic, derives projects, builds a view', () => {
  const s = snapshot({ agents: [...crew('amber'), ...crew('birch', { leads: 2 })] });
  assert.doesNotThrow(() => validateSnapshot(s));
  assert.equal(s.now, NOW);
  assert.deepEqual(s.projects.map(p => p.name), ['amber', 'birch']);
  assert.deepEqual(snapshot({ agents: [...crew('amber'), ...crew('birch', { leads: 2 })] }), s);
  const view = toSnapshotView(s);
  assert.equal(view.agents.length, s.agents.length);
  assert.equal(view.now, NOW);
  assert.doesNotThrow(() => validateSnapshot(snapshot()));
  assert.equal(snapshot({ now: 5 }).now, 5);
  assert.doesNotThrow(() => validateSnapshot(snapshot({ agents: crew('a'), projects: [project('a')], dock: null })));
});
