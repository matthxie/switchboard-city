// Compat (d) and (e): the snapshot contract keeps Agentville's behaviour and names (6e6919c).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as contract from '../contract/index.js';
import { validateSnapshot, toSnapshotView, makeView, viewFromFixture, SNAPSHOT_VERSION } from '../contract/index.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'engine');
const readFixture = n => JSON.parse(fs.readFileSync(path.join(DIR, `${n}.json`), 'utf8'));
const canon = v => JSON.stringify(v, (k, x) => (x instanceof Map ? { __map: [...x.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)) } : x));
const digest = v => crypto.createHash('sha256').update(canon(v)).digest('hex').slice(0, 16);
const withoutV = ({ v, ...rest }) => rest;
// contract 1.1 adds projects[].world; the old makeView dropped it, so it is left out of the comparison
const withoutWorld = view => ({ ...view, projects: (view.projects || []).map(({ world, ...p }) => p) });

// sha256 (first 16 hex) of the canonical JSON of the OLD makeView(fixture, { now: fixture.now, demo }) output at 6e6919c
// (web/src/engine/snapshot.js), with byId as sorted entries. The new view must equal it apart from the added `v` field.
const OLD_VIEW_DIGEST = {
  busy: '0c2ffb8cb98745af', 'city-cap': 'def7903c45d9f326', citydemo: 'b325179f3d4d33bf', harbour: 'a961022c68c03447',
  'harbour-3': '9d90e09cababa994', 'harbour-6': 'acdfdcee4c696c89', 'harbour-10': '81f56c8ea4467dc1', 'harbour-few': '13fed63c6ac4523b',
  'harbour-mix': 'f69d440b8a7483ed', 'sequence-50#0': '7e1f06f56aa3c80c', 'sequence-50#49': '5145e2904a7cb649', 'six-styles': '6e9398bc39cb1baa',
  stress: '346b6778cf38a1f3',
  // two-skins (contract 1.1, added after the extraction): this package's makeView before 1.1, which gives the 6e6919c
  // digest for every fixture above (six-styles, its source, included); `world` is the 1.1 field it dropped
  'two-skins': 'eaefc30dd925db75',
};

/** Every frozen snapshot: a plain fixture, or frame 0 and frame 49 of a sequence. */
const snapshots = () => {
  const out = [];
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.json') && !f.endsWith('.layout.json')).sort()) {
    const name = f.slice(0, -5), fx = readFixture(name);
    if (fx.frames) { out.push([`${name}#0`, { ...fx, ...fx.frames[0] }], [`${name}#49`, { ...fx, ...fx.frames[49] }]); } else out.push([name, fx]);
  }
  return out;
};

test('every frozen fixture passes validateSnapshot', () => {
  const all = snapshots();
  assert.equal(all.length, Object.keys(OLD_VIEW_DIGEST).length);
  for (const [name, fx] of all) assert.doesNotThrow(() => validateSnapshot(fx), name);
});

test('toSnapshotView(fixture) equals the old makeView output, apart from the added v field', () => {
  for (const [name, fx] of snapshots()) {
    const view = toSnapshotView(fx);
    assert.equal(view.v, SNAPSHOT_VERSION, `${name}: v`);
    assert.equal(SNAPSHOT_VERSION, 1);
    assert.equal(digest(withoutWorld(withoutV(view))), OLD_VIEW_DIGEST[name], `${name}: the view differs from the 6e6919c makeView output`);
  }
});

test('old import names: makeView, toView, viewFromFixture, copyAgentFields, AGENT_FIELDS', () => {
  for (const n of ['makeView', 'toView', 'viewFromFixture', 'copyAgentFields']) assert.equal(typeof contract[n], 'function', n);
  assert.ok(Array.isArray(contract.AGENT_FIELDS) && contract.AGENT_FIELDS.includes('id') && contract.AGENT_FIELDS.includes('bucket'));
  const fx = readFixture('citydemo');
  assert.deepEqual(viewFromFixture(fx), makeView(fx, { now: fx.now, demo: false }), 'viewFromFixture = makeView(fx, { now, demo })');
  const a = fx.agents[0];
  const copy = contract.copyAgentFields(a);
  assert.equal(copy.id, a.id);
  assert.notEqual(copy, a);
});

test("toView(S) takes Agentville's app state { agents, data, dock, hideQuiet, reduceMotion }", () => {
  const fx = readFixture('citydemo');
  const S = { agents: fx.agents, data: { agents: fx.agents, projects: fx.projects }, dock: fx.dock, hideQuiet: false, reduceMotion: false };
  const view = contract.toView(S, { now: fx.now });
  assert.equal(view.agents.length, makeView(fx, { now: fx.now }).agents.length);
  assert.equal(view.now, fx.now);
});

test('contract 1.2 adds agents[].needsYou: optional, never set by Agentville, and a source without it has no needsYou in its view', () => {
  for (const [name, fx] of snapshots()) {
    const view = toSnapshotView(fx);
    assert.ok([...view.byId.values()].every(a => !('needsYou' in a)), `${name}: no needsYou key`);
  }
  const payload = JSON.parse(fs.readFileSync(path.join(DIR, '..', '..', 'adapters', 'agentville', 'fixtures', 'api-agents.json'), 'utf8'));
  assert.ok(!JSON.stringify(payload).includes('needsYou'), 'the recorded Agentville payload never sets needsYou');
  assert.ok(contract.AGENT_FIELDS.includes('needsYou'));
  assert.equal(toSnapshotView({ agents: [{ id: 'a', needsYou: true }] }, { now: 0 }).byId.get('a').needsYou, true);
});
