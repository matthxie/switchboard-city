// Ladder mode of the camera controller (createCameraCtl({ zooms })): steps, smooth wheel and pinch round the pointer, the
// settle onto a level, persistence, and that the classic mode (no ladder) is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraCtl, zoomLadder } from '../camera-ctl.js';
import { attachInput } from '../input-ctl.js';
import { cssToWorld, FINE_ZOOMS } from '../../render/camera.js';

const VP = { w: 1440, h: 900 };
const LAND = { ox: 0, oy: 0, w: 200, h: 200 };
function fakeTimers() {
  const q = new Map(); let id = 0;
  return { q, setTimeout: (f, ms) => { q.set(++id, { f, ms }); return id; }, clearTimeout: i => q.delete(i), fire() { const all = [...q.values()]; q.clear(); for (const t of all) t.f(); } };
}
function mk(over = {}) {
  const saved = new Map(), timers = fakeTimers(), settled = [];
  const c = createCameraCtl({ vp: () => VP, store: { set: (k, v) => saved.set(k, v) }, key: 'cam', now: () => 0, zooms: 'fine', timers, onSettle: () => settled.push(c.cam.z), ...over });
  c.setRects(LAND, LAND);
  return { c, saved, timers, settled };
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('zoomLadder: fine, a custom ladder (sorted, deduped), or null for the classic steps', () => {
  assert.equal(zoomLadder('fine'), FINE_ZOOMS);
  assert.deepEqual(zoomLadder([2, 1, 1, 0.5, -1, NaN]), [0.5, 1, 2]);
  assert.equal(zoomLadder(undefined), null); assert.equal(zoomLadder([1]), null); assert.equal(zoomLadder('x'), null);
});

test('ladder: zoomStep and the + / - keys walk every level, free of the Map fit lock', () => {
  const { c } = mk(); c.set({ v: 2, x: 30, y: 40, z: FINE_ZOOMS[0] });
  const seen = [c.cam.z];
  while (c.zoomStep(1)) seen.push(c.cam.z);
  assert.deepEqual(seen, FINE_ZOOMS);
  c.key('-'); assert.equal(c.cam.z, 5);
  c.set({ v: 2, x: 30, y: 40, z: 0.375 });
  assert.ok(near(c.cam.x, 30) && near(c.cam.y, 40), 'a far zoom keeps its centre (no fit lock)');
});

test('ladder: a pinch scales round the pointer, then settles on the nearest level once, after the debounce', () => {
  const { c, saved, timers, settled } = mk(); c.set({ v: 2, x: 50, y: 50, z: 1 }); saved.clear();
  const a = { x: 300, y: 200 }, w0 = cssToWorld(c.cam, VP, a.x, a.y);
  for (let i = 0; i < 5; i++) c.wheel(-6, a, { ctrlKey: true, deltaMode: 0 });
  assert.ok(c.gesturing && c.cam.z > 1.3 && c.cam.z < 1.4, `continuous zoom ${c.cam.z}`);
  const w1 = cssToWorld(c.cam, VP, a.x, a.y);
  assert.ok(near(w0.tx, w1.tx) && near(w0.ty, w1.ty), 'the point under the pointer stays');
  assert.equal(saved.size, 0, 'nothing saved during the gesture');
  assert.equal(timers.q.size, 1, 'one settle timer, re-armed by each event');
  timers.fire();
  assert.equal(c.gesturing, false); assert.equal(c.cam.z, 1); assert.deepEqual(settled, [1]);
  const w2 = cssToWorld(c.cam, VP, a.x, a.y);
  assert.ok(near(w0.tx, w2.tx) && near(w0.ty, w2.ty), 'the settle keeps the anchor too');
  assert.equal(saved.get('cam').z, 1);
  assert.equal(timers.q.size, 0, 'no timer left once settled');
});

test('ladder: a plain wheel zooms smoothly too, held to the ladder range; get() reports a level mid-gesture', () => {
  const { c, timers } = mk(); c.set({ v: 2, x: 50, y: 50, z: 4 });
  c.wheel(-1000, { x: 10, y: 10 });
  assert.equal(c.cam.z, 6);
  c.wheel(30, { x: 10, y: 10 });
  assert.ok(c.cam.z < 6 && c.cam.z > 5);
  assert.ok(FINE_ZOOMS.includes(c.get().z));
  timers.fire(); assert.ok(FINE_ZOOMS.includes(c.cam.z));
});

test('ladder: a step during a gesture ends it without a second settle', () => {
  const { c, timers, settled } = mk(); c.set({ v: 2, x: 50, y: 50, z: 2 });
  c.wheel(-20, { x: 0, y: 0 }, { ctrlKey: true });
  c.zoomStep(1);
  assert.equal(c.gesturing, false); assert.equal(c.cam.z, 3); assert.equal(timers.q.size, 0); assert.deepEqual(settled, []);
});

test('ladder: a saved camera from the classic levels (or off the ladder) still loads', () => {
  for (const z of [0.125, 0.25, 0.5, 1, 2, 3, 4]) { const { c } = mk(); c.set({ v: 2, x: 12, y: 13, z }); assert.equal(c.cam.z, z); assert.ok(near(c.cam.x, 12)); }
  const { c } = mk(); c.set({ v: 2, x: 12, y: 13, z: 1.3 }); assert.equal(c.cam.z, 1);
  c.set({ z: 9 }); assert.equal(c.cam.z, 6);
});

test('classic mode is unchanged: wheel steps per 80 delta, no pinch, Map levels fit', () => {
  const t = fakeTimers();
  const c = createCameraCtl({ vp: () => VP, store: null, key: 'cam', now: () => 0, timers: t });
  c.setRects({ ox: 0, oy: 0, w: 20, h: 20 }, { ox: 0, oy: 0, w: 20, h: 20 }); c.set({ v: 2, x: 10, y: 10, z: 1 });
  assert.equal(c.zooms, null); assert.equal(c.pinch(1.2), false);
  assert.equal(c.wheel(-50, null, { ctrlKey: true }), false); assert.equal(c.cam.z, 1);
  c.wheel(-50, null); assert.equal(c.cam.z, 2);
  assert.equal(c.gesturing, false); assert.equal(t.q.size, 0);
});

test('input: ctrl-wheel and WebKit gesture events reach the ladder camera; a pinch is not counted twice', () => {
  const ls = new Map();
  const cv = { addEventListener: (n, f) => ls.set(n, f), removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const calls = [];
  const camera = { zooms: FINE_ZOOMS, cam: { z: 1 }, wheel: (...a) => calls.push(['wheel', a[0], a[2].ctrlKey]), pinch: (f, at) => calls.push(['pinch', +f.toFixed(3), at]) };
  attachInput({ cv, camera, pick: () => null, getHits: () => [], resolve: () => null, order: () => [], app: {} });
  const ev = o => ({ preventDefault() {}, clientX: 10, clientY: 20, ...o });
  ls.get('wheel')(ev({ deltaY: -4, ctrlKey: true }));
  ls.get('gesturestart')(ev({ type: 'gesturestart', scale: 1 }));
  ls.get('gesturechange')(ev({ type: 'gesturechange', scale: 1.2 }));
  ls.get('wheel')(ev({ deltaY: -4, ctrlKey: true }));   // WebKit's own ctrl-wheel for the same pinch: left out
  ls.get('gesturechange')(ev({ type: 'gesturechange', scale: 1.44 }));
  ls.get('gestureend')(ev({ type: 'gestureend', scale: 1.44 }));
  ls.get('wheel')(ev({ deltaY: 8 }));
  assert.deepEqual(calls, [['wheel', -4, true], ['pinch', 1.2, { x: 10, y: 20 }], ['pinch', 1.2, { x: 10, y: 20 }], ['wheel', 8, undefined]]);
});

test('ladder: flyTo crosses at a level that shows both ends, then lands on the fit of the island', () => {
  let t = 0;
  const { c } = mk({ now: () => t });
  c.set({ v: 2, x: 10, y: 10, z: 2 });
  const isle = { ox: 150, oy: 160, w: 30, h: 26 };
  assert.ok(c.flyTo(isle));
  assert.ok(c.cam.z < 2 && c.tweening, 'zoomed out to cross, a pan in flight');
  const crossing = c.cam.z;
  const end = c.get();
  for (t = 0; t <= 1000; t += 16) c.tick(t);
  assert.ok(!c.tweening);
  assert.ok(near(c.cam.x, isle.ox + isle.w / 2) && near(c.cam.y, isle.oy + isle.h / 2), `${c.cam.x},${c.cam.y}`);
  assert.ok(c.cam.z > crossing && FINE_ZOOMS.includes(c.cam.z), `lands on a ladder level: ${c.cam.z}`);
  assert.deepEqual(end, c.get(), 'get() during the flight is where it lands');
});

test('ladder: flyTo with reduced motion jumps; the classic camera has no flight', () => {
  const { c } = mk({ reduceMotion: true });
  assert.ok(c.flyTo({ ox: 150, oy: 160, w: 30, h: 26 }));
  assert.ok(!c.tweening && near(c.cam.x, 165) && near(c.cam.y, 173));
  const classic = createCameraCtl({ vp: () => VP, now: () => 0 });
  assert.equal(classic.flyTo({ ox: 0, oy: 0, w: 4, h: 4 }), false);
});
