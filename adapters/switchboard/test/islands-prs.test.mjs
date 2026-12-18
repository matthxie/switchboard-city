import '../../../tools/test-support/ensure-mods-index.mjs';
// Adapter 0.6: input.islands (the island files: name -> the sign's label, world -> the island's look) and input.prs
// (open PRs as ships at the engineer's own jetty, merged ones sailed). Fake handles and titles only.
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter, { agentId, MAX_SHIPS } from '../index.js';
import { validateSnapshot } from '../../../contract/index.js';
import { toWorldInput, resolveMod, venueAssignments } from '../../../engine/index.js';
import { buildWorld } from '../../../engine/world/build.js';

const NOW = 1_794_500_000_000;
const session = (e, h, extra = {}) => ({ engineerHandle: e, handle: h, status: 'working', lastHeartbeat: NOW, ...extra });
const ROSTER = ['ana', 'ben', 'cy'].flatMap(e => [0, 1, 2].map(i => session(e, `${e}-${i}`)));
const prList = (from, n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: from + i, title: `Fake change ${from + i}`, ...extra }));
const snap = (input, opts = {}) => { const w = []; const v = adapter.toSnapshot(input, { now: NOW, onWarning: m => w.push(m), ...opts }); return { v, w }; };
const project = (v, name) => v.projects.find(p => p.name === name);

test('version 0.6: islands and prs', () => {
  assert.equal(adapter.version, '0.6.0');
  assert.equal(MAX_SHIPS, 20);
});

test('islands[engineer].name is the label of their sign; the project name stays the handle', () => {
  const { v, w } = snap({ sessions: ROSTER, islands: { ana: { name: 'Ana Rock' }, ben: {}, cy: { name: '   ' } } }, { islands: true });
  assert.deepEqual(w, []);
  assert.deepEqual(v.projects.map(p => [p.name, p.label ?? null]), [['ana', 'Ana Rock'], ['ben', null], ['cy', null]]);
  assert.equal(v.agents.find(a => a.id === agentId('ana', 'ana-0')).project, 'ana', 'agents keep the handle as their project');
  const long = snap({ sessions: ROSTER, islands: { ana: { name: 'x'.repeat(60) } } }).v;
  assert.equal([...project(long, 'ana').label].length, 40, 'the contract cuts a label to 40 characters');
});

test('island world: worlds[engineer] wins, then islands[engineer].world, then session.world', () => {
  const sessions = [session('ana', 'a', { world: 'agentville.base' }), session('ben', 'b', { world: 'agentville.base' }), session('cy', 'c', { world: 'agentville.base' })];
  const { v } = snap({ sessions, worlds: { ana: 'agentville.fantasy' }, islands: { ana: { world: 'agentville.dusk' }, ben: { world: 'agentville.dusk' } } });
  assert.deepEqual(v.projects.map(p => [p.name, p.world]), [['ana', 'agentville.fantasy'], ['ben', 'agentville.dusk'], ['cy', 'agentville.base']]);
});

test('prs: open PRs are dock.loading, merged ones dock.sailed, each naming the engineer\'s first session; no titles', () => {
  const prs = { ana: [], ben: prList(101, 2), cy: [...prList(201, 5), { id: '199', title: 'Fake merged', state: 'merged' }] };
  const { v, w } = snap({ sessions: ROSTER, prs }, { islands: true });
  assert.deepEqual(w, []);
  assert.deepEqual(v.dock.loading, [
    { id: 101, agentId: 'sb:ben:ben-0' }, { id: 102, agentId: 'sb:ben:ben-0' },
    ...[201, 202, 203, 204, 205].map(id => ({ id, agentId: 'sb:cy:cy-0' })),
  ]);
  assert.deepEqual(v.dock.sailed, [{ id: 199, agentId: 'sb:cy:cy-0' }]);
  assert.equal(JSON.stringify(v.dock).includes('Fake'), false, 'titles never reach the snapshot');
  assert.ok(v.projects.every(p => p.prs.length === 0), 'no building sites: PRs are ships, not lots');
});

test('prs: at most MAX_SHIPS open PRs per engineer, in the order given; duplicates once', () => {
  const { v } = snap({ sessions: ROSTER, prs: { ana: [...prList(1, MAX_SHIPS + 3), { id: 1 }], ben: prList(50, 2) } });
  assert.deepEqual(v.dock.loading.filter(x => x.agentId === 'sb:ana:ana-0').map(x => x.id), Array.from({ length: MAX_SHIPS }, (_, i) => i + 1));
  assert.equal(v.dock.loading.filter(x => x.agentId === 'sb:ben:ben-0').length, 2);
});

test('prs: a PR that cannot be drawn is skipped with a warning; the roster still draws', () => {
  const { v, w } = snap({ sessions: ROSTER, prs: { ana: [{ id: 'abc' }, { id: 0 }, { id: 3, state: 'closed' }, { id: '7' }], zed: [{ id: 1 }] } });
  assert.deepEqual(v.dock.loading, [{ id: 7, agentId: 'sb:ana:ana-0' }]);
  assert.equal(w.length, 4);
  assert.match(w[0], /^prs\["ana"\]\[0\]\.id: expected a PR number/);
  assert.match(w[2], /^prs\["ana"\]\[2\]\.state: expected 'open' or 'merged', got "closed"/);
  assert.match(w[3], /^prs\["zed"\]: no session of this engineer/);
});

test('no prs, or none to draw: dock stays empty, as before', () => {
  for (const prs of [undefined, null, {}, { ana: [] }]) {
    const { v } = snap({ sessions: ROSTER, prs });
    assert.deepEqual(v.dock.loading, [], JSON.stringify(prs));
  }
});

test('bad islands or prs shapes throw with a message that says what to send', () => {
  const bad = [
    [{ islands: [] }, /islands: expected \{ \[engineerHandle\]/],
    [{ islands: { ana: 'x' } }, /islands\["ana"\]: expected \{ name\?, world\? \}/],
    [{ islands: { ana: { name: 3 } } }, /islands\["ana"\]\.name: expected a string/],
    [{ islands: { ana: { world: '' } } }, /islands\["ana"\]\.world: expected a non-empty string/],
    [{ prs: [] }, /prs: expected \{ \[engineerHandle\]/],
    [{ prs: { ana: {} } }, /prs\["ana"\]: expected an array/],
    [{ prs: { ana: [7] } }, /prs\["ana"\]\[0\]: expected \{ id, title\?, state\? \}/],
  ];
  for (const [extra, re] of bad) assert.throws(() => adapter.toSnapshot({ sessions: ROSTER, ...extra }, { now: NOW }), re);
});

test('the snapshot with islands and prs passes the contract and is deterministic', () => {
  const input = { sessions: ROSTER, islands: { ben: { name: 'Ben Rock' } }, prs: { ben: prList(1, 2), cy: prList(10, 5) } };
  const a = adapter.toSnapshot(input, { now: NOW, islands: true }), b = adapter.toSnapshot(input, { now: NOW, islands: true });
  const plain = v => ({ ...v, byId: [...v.byId] });
  assert.deepEqual(plain(a), plain(b));
  assert.deepEqual(validateSnapshot({ now: NOW, agents: a.agents, projects: a.projects, dock: a.dock, layout: a.layout }), { ok: true, errors: [] });
});

test('ships: each engineer\'s open PRs berth at their own island\'s jetty (0, 2 and 5 ships)', () => {
  const view = adapter.toSnapshot({ sessions: ROSTER, prs: { ana: [], ben: prList(1, 2), cy: [...prList(10, 5), { id: 9, state: 'merged' }] } }, { now: NOW, islands: true });
  const mod = resolveMod('agentville.fantasy');
  const { input, serverId } = toWorldInput(view, { seed: 1, salt: 'ships', features: mod.features });
  const persisted = { seed: 1, blocks: {}, lots: {} };
  const world = buildWorld(input, persisted, { mod, now: NOW, seed: 1, serverId });
  const jetties = Object.values(world.venues).filter(v => v.kind === 'jetty');
  assert.deepEqual(jetties.map(j => j.owner).sort(), ['ana', 'ben', 'cy']);
  const { prs } = venueAssignments(world, input, mod, persisted, {});
  const at = Object.fromEntries(jetties.map(j => [j.owner, Object.entries(prs).filter(([, b]) => b.venue === j.id).map(([id]) => id).sort()]));
  assert.deepEqual(at, { ana: [], ben: ['ben#1', 'ben#2'], cy: ['cy#10', 'cy#11', 'cy#12', 'cy#13', 'cy#14'] });
  assert.ok(Object.values(prs).every(b => b.model === 'cutter'), 'an unknown size is a cutter');
  assert.deepEqual(world.lint.filter(l => String(l.kind).startsWith('venue')), []);
});

test('islands: every island file is a place (contract 1.4), with or without a session today', async () => {
  const { toSnapshot } = await import('../index.js');
  const now = Date.parse('2026-12-01T12:00:00Z');
  const v = toSnapshot({ now, sessions: [{ engineerHandle: 'ana', handle: 'a1', status: 'working', lastHeartbeat: '2026-12-01T11:59:00Z' }],
    islands: { ben: {}, ana: { world: 'agentville.fantasy' } } }, { islands: true });
  assert.deepEqual(v.places, ['ana', 'ben']);
  assert.equal('places' in toSnapshot({ now, sessions: [], islands: { ben: {} } }), false, 'only for the separate layout');
});
