// idle-work.js: the between-frames raster and prefetch slices, with a fake renderer and manual timers (no DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createIdleWork } from '../idle-work.js';

/** Manual timers: run() fires due callbacks (each once) until none is left or `max` ran. */
function timers() {
  const q = [];
  let id = 0;
  const setTimeout = cb => { q.push(['t', cb]); return ++id; };
  const idle = cb => { q.push(['i', cb]); return ++id; };
  const run = (max = 1000) => { let n = 0; while (q.length && n < max) { const [k, cb] = q.shift(); k === 'i' ? cb(6) : cb(); n++; } return n; };
  return { setTimeout, idle, run, size: () => q.length };
}

/**
 * A Map-zoom renderer: the view is complete (nothing queued, no stale tile) and `ring` ring tiles are left. Each prefetch
 * slice gathers one ring tile, which queues `perTile` sprites (renderer.js bakeMap with frameBudget 0) and bakes the tile
 * only once its sprites are built; rasterIdle pumps the queue.
 */
function mapRenderer({ ring = 3, perTile = 4 } = {}) {
  const st = { queued: 0, groundPending: 0, ringLeft: ring, built: 0, prefetches: 0, rasters: 0, waiting: false };
  return {
    st,
    stats: () => ({ queued: st.queued, groundPending: st.groundPending }),
    wantsPrefetch: () => !st.queued && !st.groundPending && st.ringLeft > 0,
    prefetchIdle() {
      st.prefetches++;
      if (st.waiting) { st.waiting = false; st.ringLeft--; }   // its sprites are built now: the tile bakes
      else { st.queued += perTile; st.waiting = true; }        // the gather queues the tile's sprites
      return { built: 0, baked: 0, more: st.ringLeft > 0 };
    },
    rasterIdle() { st.rasters++; const n = Math.min(2, st.queued); st.queued -= n; st.built += n; return n; },
  };
}

test('a Map-zoom prefetch slice that queues ring sprites drains them with no frame, and the ring finishes', () => {
  const t = timers(), r = mapRenderer();
  let frames = 0;
  // invalidate counts a frame request but never draws: a still view on demand gets no frame by itself
  const w = createIdleWork({ renderer: () => r, canRun: () => true, invalidate: () => { frames++; }, setTimeout: t.setTimeout, idle: t.idle });
  w.rasterSoon(); w.prefetchSoon();   // what frame() calls after a draw
  t.run();
  assert.equal(r.st.queued, 0, 'no sprite stays queued');
  assert.equal(r.st.ringLeft, 0, 'every ring tile baked');
  assert.equal(r.st.built, 12);
  assert.equal(t.size(), 0, 'nothing left scheduled');
  assert.ok(frames > 0);
});

test('raster slices keep going while sprites are queued, then stop', () => {
  const t = timers(), r = mapRenderer({ ring: 0 });
  r.st.queued = 5;
  const w = createIdleWork({ renderer: () => r, canRun: () => true, invalidate() {}, setTimeout: t.setTimeout, idle: t.idle });
  w.rasterSoon();
  w.rasterSoon();   // one slice at a time
  assert.equal(t.size(), 1);
  t.run();
  assert.equal(r.st.queued, 0);
  assert.equal(r.st.rasters, 3);
  assert.equal(t.size(), 0);
});

test('nothing runs while the view cannot (hidden, or not the town)', () => {
  const t = timers(), r = mapRenderer();
  r.st.queued = 2;
  const w = createIdleWork({ renderer: () => r, canRun: () => false, invalidate() {}, setTimeout: t.setTimeout, idle: t.idle });
  w.rasterSoon(); w.prefetchSoon();
  t.run();
  assert.equal(r.st.rasters, 0);
  assert.equal(r.st.prefetches, 0);
  assert.equal(r.st.queued, 2);
});

test('no renderer yet: nothing is scheduled', () => {
  const t = timers();
  const w = createIdleWork({ renderer: () => null, canRun: () => true, invalidate() {}, setTimeout: t.setTimeout, idle: t.idle });
  w.rasterSoon(); w.prefetchSoon();
  assert.equal(t.size(), 0);
});

test('stop() clears the raster timer and nothing runs or is scheduled after it', () => {
  const t = timers(), r = mapRenderer();
  const cleared = [];
  const w = createIdleWork({ renderer: () => r, canRun: () => true, invalidate() {}, setTimeout: t.setTimeout, clearTimeout: id => cleared.push(id), idle: t.idle });
  r.st.queued = 4;
  w.rasterSoon();
  assert.equal(t.size(), 1);
  w.stop();
  assert.deepEqual(cleared, [1], 'the pending raster timer is cleared');
  t.run();
  assert.equal(r.st.rasters, 0, 'a slice that comes due after stop does nothing');
  w.rasterSoon(); w.prefetchSoon();
  assert.equal(t.size(), 0, 'nothing new is scheduled');
});
