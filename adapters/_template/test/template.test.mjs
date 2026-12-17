import test from 'node:test';
import assert from 'node:assert/strict';
import adapter from '../index.js';

test('interface', () => {
  assert.equal(typeof adapter.id, 'string');
  assert.equal(typeof adapter.version, 'string');
  assert.equal(typeof adapter.toSnapshot, 'function');
});

test('maps items to agents, deterministically', () => {
  const input = { items: [{ id: 'a', group: 'g', busy: true }, { id: 'b' }] };
  const v = adapter.toSnapshot(input, { now: 1 });
  assert.equal(v.byId.get('a').bucket, 'building');
  assert.equal(v.byId.get('b').bucket, 'resting');
  assert.deepEqual(adapter.toSnapshot(input, { now: 1 }), v);
});

test('a bad input says what to fix', () => {
  assert.throws(() => adapter.toSnapshot({}), /input\.items must be an array/);
});
