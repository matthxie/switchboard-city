import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import adapter, { trafficEdges, agentId } from '../index.js';
import { validateSnapshot } from '../../../contract/index.js';

const roster = JSON.parse(readFileSync(new URL('../fixtures/fake-roster.json', import.meta.url), 'utf8'));
const one = (status, extra = {}) => ({ sessions: [{ engineerHandle: 'e', handle: 's', status, lastHeartbeat: 1000, ...extra }] });
const agent = (input, id = 'sb:e:s') => adapter.toSnapshot(input, { now: 5000 }).byId.get(id);

test('adapter has the interface', () => {
  assert.equal(adapter.id, 'switchboard');
  assert.equal(typeof adapter.version, 'string');
  assert.equal(typeof adapter.toSnapshot, 'function');
});

test('working -> building, no marker', () => {
  const a = agent(one('working'));
  assert.equal(a.bucket, 'building');
  assert.equal(a.prompt, undefined);
});

test('needs_human -> waiting with the needs-you marker', () => {
  const a = agent(one('needs_human'));
  assert.equal(a.bucket, 'waiting');
  assert.equal(a.prompt, 'question');
  assert.equal(a.severity, 'attention');
});

test('idle -> resting, live', () => {
  const a = agent(one('idle'));
  assert.equal(a.bucket, 'resting');
  assert.notEqual(a.live, false);
});

test('sleeping -> resting with live:false', () => {
  const a = agent(one('sleeping'));
  assert.equal(a.bucket, 'resting');
  assert.equal(a.live, false);
});

test('a pending exchange sets the marker on the addressed session', () => {
  const snap = adapter.toSnapshot(roster);
  assert.equal(snap.byId.get(agentId('eng-north', 'api-refactor')).prompt, 'question');
  assert.equal(snap.byId.get(agentId('eng-south', 'web-polish')).prompt, 'question');
  assert.equal(snap.byId.get(agentId('eng-south', 'test-sweep')).prompt, undefined);
});

test('heartbeat as ISO or ms becomes lastActivityAt in ms', () => {
  assert.equal(agent(one('idle', { lastHeartbeat: '2026-12-17T11:58:00Z' })).lastActivityAt, Date.parse('2026-12-17T11:58:00Z'));
  assert.equal(agent(one('idle', { lastHeartbeat: 1234 })).lastActivityAt, 1234);
});

test('one project per engineer, dock empty, name = handle, summary dropped', () => {
  const snap = adapter.toSnapshot(roster);
  assert.deepEqual(snap.projects.map(p => p.name), ['eng-north', 'eng-south', 'eng-west']);
  assert.ok(snap.projects.every(p => p.prs.length === 0));
  assert.deepEqual(snap.dock, { loading: [], sailed: [], total: 0, level: 1 });
  assert.equal(snap.agents.length, 9);
  assert.ok(!JSON.stringify(snap.agents).includes('fake summary'));
  assert.equal(snap.byId.get('sb:eng-north:docs-pass').name, 'docs-pass');
});

test('ids are stable and unique; same input gives equal output', () => {
  const a = adapter.toSnapshot(roster), b = adapter.toSnapshot(structuredClone(roster));
  assert.deepEqual(a, b);
  assert.equal(new Set(a.agents.map(x => x.id)).size, 9);
  assert.equal(agentId('eng-north', 'docs-pass'), 'sb:eng-north:docs-pass');
});

test('the output is a valid source', () => {
  const snap = adapter.toSnapshot(roster);
  const src = { now: snap.now, agents: snap.agents, projects: snap.projects, dock: snap.dock };
  assert.deepEqual(validateSnapshot(src), { ok: true, errors: [] });
});

test('trafficEdges gives agent id pairs and drops unknown sessions', () => {
  assert.deepEqual(trafficEdges(roster), [
    { from: 'sb:eng-south:test-sweep', to: 'sb:eng-north:api-refactor' },
    { from: 'sb:eng-west:cache-tune', to: 'sb:eng-south:web-polish' },
  ]);
  assert.deepEqual(trafficEdges({ ...one('idle'), exchanges: [{ id: 'x', from: 'gone', to: 's' }] }), []);
});

test('bad input gives a clear error', () => {
  assert.throws(() => adapter.toSnapshot(null), /expected \{ sessions/);
  assert.throws(() => adapter.toSnapshot({}), /sessions: expected an array/);
  assert.throws(() => adapter.toSnapshot(one('flying')), /sessions\[0\]\.status: expected one of working, needs_human, idle, sleeping/);
  assert.throws(() => adapter.toSnapshot(one('idle', { lastHeartbeat: 'soon' })), /lastHeartbeat: expected an ISO date/);
  assert.throws(() => adapter.toSnapshot({ sessions: [one('idle').sessions[0], one('idle').sessions[0]] }), /duplicate id/);
});

test('an ambiguous bare handle in an exchange says how to fix it', () => {
  const s = h => ({ engineerHandle: h, handle: 'same', status: 'idle', lastHeartbeat: 1 });
  assert.throws(() => adapter.toSnapshot({ sessions: [s('a'), s('b')], exchanges: [{ id: 'x', from: 'a:same', to: 'same' }] }), /Write it as "<engineerHandle>:same"/);
});
