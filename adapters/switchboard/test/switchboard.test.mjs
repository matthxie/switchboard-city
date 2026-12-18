import test from 'node:test';
import assert from 'node:assert/strict';
import adapter, { trafficEdges, agentId } from '../index.js';
import { validateSnapshot } from '../../../contract/index.js';
import { fixturesIn, runAdapter } from '../../../tools/test-support/plugin-harness.mjs';

const roster = fixturesIn(new URL('../fixtures', import.meta.url)).find(f => f.name === 'fake-roster').data;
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

test('the output is a valid source, the same every run', () => {
  assert.deepEqual(runAdapter(adapter, roster).problems, []);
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
  assert.throws(() => adapter.toSnapshot({ sessions: [one('idle').sessions[0], one('idle').sessions[0]] }), /duplicate id/);
});

test('an ambiguous bare handle in an exchange says how to fix it', () => {
  const s = h => ({ engineerHandle: h, handle: 'same', status: 'idle', lastHeartbeat: 1 });
  assert.throws(() => adapter.toSnapshot({ sessions: [s('a'), s('b')], exchanges: [{ id: 'x', from: 'a:same', to: 'same' }] }), /Write it as "<engineerHandle>:same"/);
});

test('worlds: input.worlds and session.world set project.world (input.worlds wins); none leaves it out', () => {
  const s = (e, h, extra = {}) => ({ engineerHandle: e, handle: h, status: 'idle', lastHeartbeat: 1, ...extra });
  const snap = adapter.toSnapshot({ sessions: [s('a', 'x'), s('b', 'y', { world: 'agentville.fantasy' }), s('b', 'z', { world: 'other.world' }), s('c', 'w')],
    worlds: { a: 'agentville.dusk', b: 'agentville.dusk' } }, { now: 5 });
  assert.deepEqual(snap.projects.map(p => [p.name, p.world]), [['a', 'agentville.dusk'], ['b', 'agentville.dusk'], ['c', undefined]]);
  assert.ok(!('world' in snap.projects[2]));
  const bySession = adapter.toSnapshot({ sessions: [s('b', 'y'), s('b', 'z', { world: 'agentville.dusk' })] }, { now: 5 });
  assert.equal(bySession.projects[0].world, 'agentville.dusk');
  assert.deepEqual(validateSnapshot(bySession), { ok: true, errors: [] });
  // the roster without worlds is unchanged: no project carries a world
  assert.ok(adapter.toSnapshot(roster).projects.every(p => !('world' in p)));
});

test('worlds: a bad world says what to send', () => {
  assert.throws(() => adapter.toSnapshot({ ...one('idle'), worlds: ['agentville.dusk'] }), /worlds: expected \{ \[engineerHandle\]: worldId \}/);
  assert.throws(() => adapter.toSnapshot({ ...one('idle'), worlds: { e: 3 } }), /worlds\["e"\]: expected a non-empty string/);
  assert.throws(() => adapter.toSnapshot(one('idle', { world: '' })), /sessions\[0\]\.world: expected a non-empty string/);
});

test('one bad session does not blank the roster: unknown status -> resting, bad heartbeat -> 0, each with a warning', () => {
  const ok = { engineerHandle: 'e', handle: 'ok', status: 'working', lastHeartbeat: 1000 };
  const odd = { engineerHandle: 'e', handle: 's', status: 'flying', lastHeartbeat: 'soon' };
  const gone = { engineerHandle: 'e', handle: 't', status: 'idle' };
  const warnings = [];
  const snap = adapter.toSnapshot({ sessions: [ok, odd, gone] }, { now: 5000, onWarning: w => warnings.push(w) });
  assert.equal(snap.agents.length, 3);
  assert.equal(snap.byId.get('sb:e:ok').bucket, 'building');
  assert.equal(snap.byId.get('sb:e:s').bucket, 'resting');
  assert.notEqual(snap.byId.get('sb:e:s').live, false);
  assert.equal(snap.byId.get('sb:e:s').lastActivityAt, 0);
  assert.equal(snap.byId.get('sb:e:t').lastActivityAt, 0);
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /^sessions\[1\]\.status: expected one of working, needs_human, idle, sleeping, got "flying"\. Drawn as idle \(resting\)\./);
  assert.match(warnings[1], /^sessions\[1\]\.lastHeartbeat: expected an ISO date string or a number of ms, got "soon"\. Drawn as 0/);
  assert.match(warnings[2], /^sessions\[2\]\.lastHeartbeat: .*got undefined/);
  assert.deepEqual(validateSnapshot(snap), { ok: true, errors: [] });
  // without onWarning the same input still draws; trafficEdges accepts it too
  assert.equal(adapter.toSnapshot({ sessions: [ok, odd] }, { now: 5000 }).agents.length, 2);
  assert.deepEqual(trafficEdges({ sessions: [ok, odd], exchanges: [{ id: 'x', from: 'ok', to: 's' }] }), [{ from: 'sb:e:ok', to: 'sb:e:s' }]);
});

test('world hooks see the session handle as the agent name (shortName), not a generic label', async () => {
  const { toWorldInput } = await import('../../../engine/index.js');
  const { input } = toWorldInput(adapter.toSnapshot(roster), { seed: 1 });
  assert.deepEqual(input.agents.map(a => a.name).sort(), roster.sessions.map(s => s.handle).sort());
  assert.equal(agent(one('idle')).shortName, 's');
});

test('needs_human and a pending exchange set needsYou (contract 1.2); other sessions do not', () => {
  assert.equal(agent(one('needs_human')).needsYou, true);
  assert.ok(!('needsYou' in agent(one('working'))));
  const snap = adapter.toSnapshot(roster);
  assert.equal(snap.byId.get(agentId('eng-north', 'api-refactor')).needsYou, true);
  assert.ok(!('needsYou' in snap.byId.get(agentId('eng-south', 'test-sweep'))));
});

test('islands: opts.islands asks for the separate layout (snapshot layout apart); without it the view has no layout', () => {
  assert.equal(adapter.toSnapshot(roster, { now: 5000, islands: true }).layout, 'apart');
  assert.equal('layout' in adapter.toSnapshot(roster, { now: 5000 }), false);
  assert.equal('layout' in adapter.toSnapshot(roster, { now: 5000, islands: false }), false);
  for (const f of fixturesIn(new URL('../fixtures/islands', import.meta.url))) {
    const view = adapter.toSnapshot(f.data, { now: f.data.now, islands: true });
    assert.equal(view.layout, 'apart', f.name);
    assert.equal(view.projects.length, Number(f.name.replace('islands-', '').replace('join', '4').replace('ships', '3').replace('skins', '3')), `${f.name}: one project per engineer`);
  }
});
