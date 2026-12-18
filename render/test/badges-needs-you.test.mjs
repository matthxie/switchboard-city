// The "needs you" badge (contract 1.2 agents[].needsYou) looks different from plain waiting, and only an agent with
// needsYou set wears it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeKind, badgeSprite } from '../overlay/badges.js';

test('needsYou wears its own badge kind; without it nothing changes', () => {
  assert.equal(badgeKind({ bucket: 'waiting', prompt: 'question', severity: 'attention', needsYou: true }), 'you');
  assert.equal(badgeKind({ bucket: 'building', needsYou: true }), 'you');
  assert.equal(badgeKind({ bucket: 'resting', needsYou: true }), 'you');
  assert.equal(badgeKind({ bucket: 'waiting', prompt: 'question', severity: 'attention' }), 'wait');
  assert.equal(badgeKind({ bucket: 'waiting', needsYou: false }), 'wait');
  // an error and a pushed notice still come first
  assert.equal(badgeKind({ bucket: 'stalled', severity: 'error', needsYou: true }), 'error');
  assert.equal(badgeKind({ notice: 'hi', needsYou: true }), 'note');
});

test('the needs-you sprite differs from the wait and need sprites', () => {
  const calls = [];
  const fake = (w, h) => ({ width: w, height: h, getContext: () => ({ set fillStyle(v) { calls.push(v); }, fillRect() {} }) });
  for (const k of ['you', 'wait', 'need']) assert.ok(badgeSprite(k, 0, fake), k);
  const fills = new Set(calls);
  assert.ok(fills.size >= 3);
  const paints = k => { calls.length = 0; badgeSprite(k, 0, (w, h) => fake(w, h)); return calls.join(','); };
  assert.notEqual(paints('you'), paints('wait'));
  assert.notEqual(paints('you'), paints('need'));
});
