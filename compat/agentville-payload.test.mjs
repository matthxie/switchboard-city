// Compat: Agentville's /api/agents payload (adapters/agentville/fixtures/api-agents.json, recorded in the shape
// server/serve.mjs sends) stays a valid SnapshotSource, and both paths into the village give the view Agentville drew
// before the package existed (contract toView(S)).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import adapter from '../adapters/agentville/index.js';
import { validateSnapshot, toSnapshotView, toView } from '../contract/index.js';

const payload = JSON.parse(readFileSync(new URL('../adapters/agentville/fixtures/api-agents.json', import.meta.url), 'utf8'));
const NOW = payload.serverTime;
const S = { data: payload, dock: payload.dock || null, agents: payload.agents.filter(a => !a.hidden), hideQuiet: true, reduceMotion: false };
const old = () => toView(S, { selected: null, now: NOW });

test('the recorded payload validates', () => {
  const r = validateSnapshot(payload);
  assert.ok(r.ok, r.errors.join('\n'));
});

test('payload through the adapter equals the old toView(S)', () => {
  assert.deepEqual(adapter.toSnapshot(payload, { hideQuiet: true, now: NOW }), old());
});

test('payload as the SnapshotSource through toSnapshotView keeps every agent the server sent', () => {
  const v = toSnapshotView(payload, { now: NOW });
  assert.deepEqual([...v.byId.keys()], payload.agents.map(a => a.id));
  assert.deepEqual(v.projects, old().projects);
  assert.deepEqual(v.dock, old().dock);
  assert.deepEqual(v.counts, payload.counts);
});
