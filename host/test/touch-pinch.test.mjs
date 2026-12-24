// Two fingers on a touchscreen (input-ctl.js): they zoom round their middle and pan with it, on the classic steps and on a
// zoom ladder. A pinch selects nothing, opens no menu, and is never counted twice (WebKit's gesture events, ctrl-wheel).
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createCameraCtl } from '../camera-ctl.js';
import { attachInput } from '../input-ctl.js';
import { FINE_ZOOMS } from '../../render/camera.js';

const VP = { w: 1000, h: 600 }, LAND = { ox: 0, oy: 0, w: 200, h: 200 };

function setup({ zooms = null, z = 1 } = {}) {
  const cv = new EventTarget(), calls = [], settle = [];
  cv.getBoundingClientRect = () => ({ left: 0, top: 0, width: VP.w, height: VP.h });
  const timers = { setTimeout: f => settle.push(f), clearTimeout: () => { settle.length = 0; } };
  const camera = createCameraCtl({ vp: () => VP, now: () => 0, reduceMotion: true, zooms, timers });
  camera.setRects(LAND, LAND);
  camera.set({ v: 2, x: 100, y: 100, z });
  camera.userMoved = false;
  const note = name => (...a) => calls.push([name, ...a]);
  attachInput({ cv, host: null, camera, getHits: () => [], pick: () => ({ raw: 'a' }), resolve: () => ({ id: 'a' }), order: () => ['a'], screenAt: () => null,
    app: { select: note('select'), menu: note('menu'), activate: note('activate') } });
  const send = (type, id, x, y, more = {}) => cv.dispatchEvent(Object.assign(new Event(type, { cancelable: true }),
    { pointerId: id, isPrimary: id === 1, pointerType: 'touch', button: 0, clientX: x, clientY: y, deltaY: 0, ...more }));
  /** Two fingers side by side round (x, y), `d` apart: put down, or moved there in small steps. */
  let last = null;
  const down = (d, x = 500, y = 300) => { send('pointerdown', 1, x - d / 2, y); send('pointerdown', 2, x + d / 2, y); last = { d, x, y }; };
  const to = (d, x = last.x, y = last.y) => {
    const from = last;
    for (let i = 1; i <= 10; i++) {
      const at = k => from[k] + (({ d, x, y })[k] - from[k]) * i / 10;
      send('pointermove', 1, at('x') - at('d') / 2, at('y')); send('pointermove', 2, at('x') + at('d') / 2, at('y'));
    }
    last = { d, x, y };
  };
  const up = (...ids) => { for (const id of ids) send('pointerup', id, last.x + (id === 1 ? -1 : 1) * last.d / 2, last.y); };
  return { cv, camera, calls, send, down, to, up, settle };
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);

test('pinch: on the classic steps two fingers step in and out, one level for every 1.5 times', () => {
  const s = setup();
  s.down(80); s.to(110);
  assert.equal(s.camera.cam.z, 1, 'not far enough for a step');
  s.to(130); assert.equal(s.camera.cam.z, 2);
  s.to(200); assert.equal(s.camera.cam.z, 3);
  s.to(120); assert.equal(s.camera.cam.z, 2, 'and back');
  s.to(80); assert.equal(s.camera.cam.z, 1);
  s.to(50); assert.ok(s.camera.cam.z < 1, 'out to the Map');
  s.up(2, 1);
});

test('pinch: the tile under the fingers stays there, on the classic steps and on a ladder', () => {
  for (const zooms of [null, 'fine']) {
    const s = setup({ zooms });
    const before = s.camera.cssToTile(700, 200);
    s.down(100, 700, 200); s.to(210);
    const after = s.camera.cssToTile(700, 200);
    near(after.x, before.x, 0.02, `x, zooms ${zooms}`); near(after.y, before.y, 0.02, `y, zooms ${zooms}`);
    assert.ok(s.camera.cam.z >= 2, `zoomed to ${s.camera.cam.z}, zooms ${zooms}`);
    s.up(1, 2);
  }
});

test('pinch: a ladder zooms smoothly with the fingers and settles on a level', () => {
  const s = setup({ zooms: 'fine' });
  s.down(100); s.to(130);
  near(s.camera.cam.z, 1.3, 1e-9, 'as far as the fingers');
  assert.equal(s.camera.gesturing, true);
  s.up(1, 2);
  for (const f of s.settle.splice(0)) f();
  assert.ok(FINE_ZOOMS.includes(s.camera.cam.z), `settled at ${s.camera.cam.z}`);
});

test('pinch: two fingers moved together pan, and the zoom stays', () => {
  const s = setup();
  const under = s.camera.cssToTile(500, 300);
  s.down(100, 500, 300); s.to(100, 560, 340);
  const now = s.camera.cssToTile(560, 340);
  near(now.x, under.x, 0.02, 'x'); near(now.y, under.y, 0.02, 'y');
  assert.equal(s.camera.cam.z, 1);
  s.up(1, 2);
  assert.equal(s.camera.userMoved, true);
});

test('pinch: it selects nothing and opens no menu, in whichever order the fingers lift', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const order of [[1, 2], [2, 1]]) {
      const s = setup();
      s.down(80); s.to(130); mock.timers.tick(2000); s.up(...order);
      assert.deepEqual(s.calls, [], `lifted ${order}`);
      assert.equal(s.camera.cam.z, 2);
    }
  } finally { mock.timers.reset(); }
});

test('pinch: a tap with two fingers moves nothing and leaves the camera to its own fit', () => {
  const s = setup();
  const before = { ...s.camera.cam };
  s.down(80); s.to(82); s.up(1, 2);
  assert.deepEqual(s.camera.cam, before); assert.equal(s.camera.userMoved, false); assert.deepEqual(s.calls, []);
});

test('pinch: the finger that stays goes on panning; the next tap selects again', () => {
  const s = setup();
  s.down(80); s.to(130); s.up(2);
  const under = s.camera.cssToTile(435, 300);
  s.send('pointermove', 1, 535, 330);
  const now = s.camera.cssToTile(535, 330);
  near(now.x, under.x, 0.02, 'x'); near(now.y, under.y, 0.02, 'y');
  s.send('pointerup', 1, 535, 330);
  assert.deepEqual(s.calls, []);
  s.send('pointerdown', 1, 300, 300); s.send('pointerup', 1, 300, 300);
  assert.equal(s.calls[0]?.[0], 'select');
});

test('pinch: a finger the browser took away without a word does not make the next touch a pinch', () => {
  const s = setup();
  s.send('pointerdown', 1, 100, 100);   // its end never arrives
  s.send('pointerdown', 1, 500, 300); s.send('pointermove', 1, 560, 300); s.send('pointerup', 1, 560, 300);
  assert.equal(s.camera.cam.z, 1);
  s.down(80); s.send('pointercancel', 1, 460, 300); s.send('pointercancel', 2, 540, 300);
  s.send('pointerdown', 1, 300, 300); s.send('pointerup', 1, 300, 300);
  assert.equal(s.calls.at(-1)?.[0], 'select', 'after a cancelled pinch a tap is a tap');
});

test('pinch: Safari\'s gesture events and a ctrl-wheel for the same fingers are left out', () => {
  const s = setup({ zooms: 'fine' });
  const gesture = (type, scale) => s.cv.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { scale, clientX: 500, clientY: 300 }));
  s.down(100); gesture('gesturestart', 1);
  s.to(130); gesture('gesturechange', 1.3);
  s.send('wheel', 0, 500, 300, { deltaY: -30, ctrlKey: true });
  near(s.camera.cam.z, 1.3, 1e-9, 'once');
  gesture('gestureend', 1.3); s.up(1, 2);
  gesture('gesturestart', 1); gesture('gesturechange', 2);
  assert.ok(s.camera.cam.z > 2, 'a trackpad pinch afterwards counts');
});
