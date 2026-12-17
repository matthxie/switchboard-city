import test from 'node:test';
import assert from 'node:assert/strict';
import adapter from '../index.js';
import { fixturesIn, runAdapter } from '../../../tools/test-support/plugin-harness.mjs';

const [sample] = fixturesIn(new URL('../fixtures', import.meta.url));

test('interface', () => {
  assert.equal(typeof adapter.id, 'string');
  assert.equal(typeof adapter.version, 'string');
  assert.equal(typeof adapter.toSnapshot, 'function');
});

test('the sample input gives a valid, deterministic snapshot', () => {
  const r = runAdapter(adapter, sample.data);
  assert.deepEqual(r.problems, []);
  assert.equal(r.view.agents.length, sample.data.items.length);
});

test('maps items to agents', () => {
  const v = adapter.toSnapshot({ items: [{ id: 'a', group: 'g', busy: true }, { id: 'b' }] }, { now: 1 });
  assert.equal(v.byId.get('a').bucket, 'building');
  assert.equal(v.byId.get('b').bucket, 'resting');
});

test('a bad input says what to fix', () => {
  assert.throws(() => adapter.toSnapshot({}), /input\.items must be an array/);
});
