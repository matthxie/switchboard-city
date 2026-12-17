import test from 'node:test';
import assert from 'node:assert/strict';
import createOverlay from '../index.js';
import { drawOverlay } from '../../../tools/test-support/plugin-harness.mjs';

test('makes { id, draw }', () => {
  const o = createOverlay();
  assert.equal(typeof o.id, 'string');
  assert.equal(typeof o.draw, 'function');
});

test('draw does not throw, pairs save and restore, and depends only on the frame', () => {
  const calls = t => drawOverlay(createOverlay(), { t }).calls;
  const a = calls(1.5);
  assert.equal(a.filter(c => c[0] === 'save').length, a.filter(c => c[0] === 'restore').length);
  assert.deepEqual(calls(1.5), a);
});
