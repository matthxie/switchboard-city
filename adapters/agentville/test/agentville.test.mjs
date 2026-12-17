import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import adapter, { toSnapshot } from '../index.js';
import { validateSnapshot, toSnapshotView, toView, isView, SNAPSHOT_VERSION } from '../../../contract/index.js';

const payload = JSON.parse(readFileSync(new URL('../fixtures/api-agents.json', import.meta.url), 'utf8'));
const NOW = payload.serverTime;
const HIDDEN = 'claude-code:bbbbbbb1-0000-4000-8000-000000000000';
const QUIET = 'claude-code:bbbbbbb2-0000-4000-8000-000000000000';

test('adapter has the interface', () => {
  assert.equal(adapter.id, 'agentville');
  assert.equal(typeof adapter.version, 'string');
  assert.equal(adapter.toSnapshot, toSnapshot);
});

test('the payload is a valid SnapshotSource as sent', () => {
  assert.deepEqual(validateSnapshot(payload), { ok: true, errors: [] });
});

test('toSnapshot returns a SnapshotView that toSnapshotView passes through unchanged', () => {
  const v = toSnapshot(payload, { now: NOW });
  assert.ok(isView(v));
  assert.equal(v.v, SNAPSHOT_VERSION);
  assert.equal(v.now, NOW);
  assert.equal(toSnapshotView(v), v);
});

test('hidden agents: left out unless showHidden, always kept in byId', () => {
  const off = toSnapshot(payload, { now: NOW }), on = toSnapshot(payload, { now: NOW, showHidden: true });
  assert.ok(!off.agents.some(a => a.id === HIDDEN));
  assert.ok(on.agents.some(a => a.id === HIDDEN));
  assert.ok(off.byId.has(HIDDEN));
});

test('hideQuiet leaves out the quiet project unless the selected agent is in it', () => {
  const shown = toSnapshot(payload, { now: NOW });
  assert.ok(shown.agents.some(a => a.id === QUIET));
  const hid = toSnapshot(payload, { now: NOW, hideQuiet: true });
  assert.ok(!hid.agents.some(a => a.id === QUIET));
  assert.deepEqual(hid.quiet, ['docs-site']);
  const kept = toSnapshot(payload, { now: NOW, hideQuiet: true, selected: QUIET });
  assert.ok(kept.agents.some(a => a.id === QUIET));
});

test('counts, dock, projects and reduceMotion come through', () => {
  const v = toSnapshot(payload, { now: NOW, reduceMotion: true });
  assert.deepEqual(v.counts, payload.counts);
  assert.equal(v.dock, payload.dock);
  assert.deepEqual(v.projects.map(p => p.name), payload.projects.map(p => p.name));
  assert.equal(v.reduceMotion, true);
  assert.equal(v.demo, false);
});

test('no payload yet: an empty view', () => {
  const v = toSnapshot(null, { now: NOW });
  assert.deepEqual(v.agents, []);
  assert.equal(v.byId.size, 0);
});

test('the same view as toView(S) after main.js ingest', () => {
  for (const opts of [{}, { showHidden: true }, { hideQuiet: true }, { hideQuiet: true, selected: QUIET }, { reduceMotion: true, selected: HIDDEN }]) {
    const S = {
      data: payload,
      dock: payload.dock || null,
      agents: payload.agents.filter(a => opts.showHidden || !a.hidden),
      hideQuiet: !!opts.hideQuiet,
      reduceMotion: !!opts.reduceMotion,
    };
    assert.deepEqual(toSnapshot(payload, { ...opts, now: NOW }), toView(S, { selected: opts.selected ?? null, now: NOW }), JSON.stringify(opts));
  }
});
