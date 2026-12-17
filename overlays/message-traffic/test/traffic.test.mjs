import test from 'node:test';
import assert from 'node:assert/strict';
import createTrafficOverlay, { progress } from '../index.js';

function fakeCtx() {
  const calls = [];
  const rec = name => (...args) => calls.push([name, ...args]);
  const ctx = { calls };
  for (const n of ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill']) ctx[n] = rec(n);
  return ctx;
}
const pts = { a: { x: 0, y: 0 }, b: { x: 100, y: 40 }, c: { x: 10, y: 10 } };
const frame = (ctx, t) => ({ ctx, t, pointOf: id => pts[id] ?? null });

test('draws one line and one dot per edge with both ends drawn', () => {
  const ctx = fakeCtx();
  createTrafficOverlay({ edges: () => [{ from: 'a', to: 'b' }, { from: 'a', to: 'missing' }] }).draw(frame(ctx, 0));
  assert.equal(ctx.calls.filter(c => c[0] === 'lineTo').length, 1);
  assert.equal(ctx.calls.filter(c => c[0] === 'arc').length, 1);
  assert.equal(ctx.lineWidth, 2);
  assert.equal(ctx.calls.at(-1)[0], 'restore');
});

test('the dot position depends only on t and is deterministic', () => {
  const dot = t => { const ctx = fakeCtx(); createTrafficOverlay({ edges: () => [{ from: 'a', to: 'b' }] }).draw(frame(ctx, t)); return ctx.calls.find(c => c[0] === 'arc').slice(1, 3); };
  assert.deepEqual(dot(1.5), dot(1.5));
  assert.notDeepEqual(dot(0), dot(1.5));
  assert.deepEqual(dot(1.5), [50, 20]);   // half way at t = 1.5 s of a 3 s period
});

test('draws nothing without edges', () => {
  const ctx = fakeCtx();
  createTrafficOverlay({ edges: () => [] }).draw(frame(ctx, 2));
  assert.equal(ctx.calls.filter(c => c[0] === 'stroke' || c[0] === 'arc').length, 0);
});

test('progress stays in 0..1', () => {
  for (const t of [-7, 0, 1, 2.9, 3, 1e6]) { const p = progress(t, 0.3); assert.ok(p >= 0 && p < 1); }
});

test('id and a clear error without edges', () => {
  assert.equal(createTrafficOverlay({ edges: () => [] }).id, 'message-traffic');
  assert.throws(() => createTrafficOverlay(), /edges must be a function/);
});
