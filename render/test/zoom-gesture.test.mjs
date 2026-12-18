// Zoom gestures in the renderer: while frame.gesture is set, a frame draws the held last frame scaled (no ground, no
// sprite, no Map tile, no layer save); the first frame after the gesture draws the view once and drops the held copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderer } from '../renderer.js';
import { sortKey, LAYER } from '../depth.js';
import { toScreen } from '../../engine/core/coords.js';
import { worldToDevice } from '../gfx-canvas2d.js';

function mk() {
  const ops = [];
  const gfx = {
    begin: () => ops.push('begin'), clear: () => ops.push('clear'), end: () => ops.push('end'),
    image: () => ops.push('image'), rect() {}, poly() {}, rects() {}, setComposite() {}, size: () => ({ w: 800, h: 600 }),
    saveLayer: name => { ops.push(['save', name]); return true; },
    drawLayer: (name, m) => { ops.push(['layer', name, m]); return true; },
    dropLayer: name => ops.push(['drop', name]),
    clipRects: () => {}, unclip() {},
  };
  class Cache {
    constructor() { this.m = new Map(); this.map = this.m; }
    get(key, make) { if (!this.m.has(key)) { make(); this.m.set(key, { img: { width: 32, height: 32 }, bounds: { x: 0, y: 0, w: 32, h: 32 }, pivot: { x: 16, y: 32 }, slices: [] }); } return this.m.get(key); }
    pump() {} cancel() { return 0; } stats() { return { queued: 0 }; }
  }
  const deps = {
    SpriteCache: Cache, spriteKey: o => o.id, rasterize: () => ({}), artView: o => o,
    placeholder: () => ({ img: { width: 32, height: 32 }, bounds: { x: 0, y: 0, w: 32, h: 32 }, pivot: { x: 16, y: 32 }, slices: [] }),
    sliceSprite: (obj, sp) => { const p = toScreen(obj.tx, obj.ty); return [{ key: sortKey(obj.tx + obj.ty, 0, LAYER.OBJECT, 0), col: 0, depth: 0, sx: 0, sy: 0, sw: 16, sh: 32, dx: p.sx, dy: p.sy - 32, img: sp.img }]; },
    createGround: () => ({ drawChunks: () => { ops.push('ground'); return { pending: 0 }; }, chunkKeys: () => [], invalidate() {} }),
    createLighting: () => ({ setTime() {}, lights: () => [], draw() {} }),
    createXray: () => ({ occluded: () => false, fadeFor: () => 1, draw() {} }),
    createActorArt: () => ({ frame: () => ({ img: { width: 16, height: 24 }, pivot: { x: 8, y: 24 } }), load() {} }),
  };
  const r = createRenderer({ canvas: {}, gfx, mod: {}, deps });
  const objects = [0, 3, 6].map((x, i) => ({ id: 'b' + i, kind: 'building', model: 'm', tx: x, ty: 1, w: 1, h: 1, z: 20, walk: 'block' }));
  r.setWorld({ objects: new Map(objects.map(o => [o.id, o])), version: 1, villages: [] });
  return { r, ops };
}
const view = { cssW: 800, cssH: 600, dpr: 2 };
const frame = (cam, o = {}) => ({ cam, view, actors: [], t: 0, night: 0, mode: cam.z <= 0.25 ? 'map' : 'town', ...o });

test('a gesture scales the held frame: no rebuild until it settles, then one full draw and the held copy goes', () => {
  const { r, ops } = mk();
  const cam0 = { x: 2, y: 2, z: 2 };
  r.draw(frame(cam0)); r.draw(frame(cam0));
  assert.deepEqual(r.stats().ways, { full: 1, keep: 1, map: 0, gesture: 0 });
  assert.equal(r.holdFrame(), true);
  assert.deepEqual(ops.at(-1), ['save', 'held']);
  ops.length = 0;
  // in-between zooms, including one in Map range: each draws the held layer only
  const anchor = { x: 100, y: 500 }, w0 = toScreen(cam0.x, cam0.y);
  for (const z of [2.3, 2.8, 3.4, 1.6, 0.2]) {
    const cam = { x: 2 + z / 10, y: 2 - z / 20, z };
    assert.ok(r.holdFrame());
    assert.deepEqual(r.draw(frame(cam, { gesture: true })), []);
    const m = ops.findLast(o => o[0] === 'layer')[2], d0 = worldToDevice(cam0, view), d1 = worldToDevice(cam, view);
    // the held layer's transform maps a world point where the gesture's camera puts it
    const wx = w0.sx + anchor.x, wy = w0.sy + anchor.y;
    // exactly: both sides use the snapped transform, so the settle onto the held level does not jump
    assert.ok(Math.abs((wx * d0.scale + d0.tx) * m[0] + m[1] - (wx * d1.scale + d1.tx)) < 1e-6);
    assert.ok(Math.abs((wy * d0.scale + d0.ty) * m[0] + m[2] - (wy * d1.scale + d1.ty)) < 1e-6);
  }
  assert.ok(!ops.includes('ground') && !ops.includes('image'), 'no ground or sprite drawn during the gesture');
  assert.ok(!ops.some(o => o[0] === 'save'), 'no layer saved during the gesture');
  assert.deepEqual(r.stats().ways, { full: 1, keep: 1, map: 0, gesture: 5 });
  assert.equal(r.stats().held, true);
  ops.length = 0;
  r.draw(frame({ x: 2.3, y: 1.9, z: 3 }));
  assert.deepEqual(r.stats().ways, { full: 2, keep: 1, map: 0, gesture: 5 }, 'one draw of the settled view');
  assert.deepEqual(ops[0], ['drop', 'held']);
  assert.equal(r.stats().held, false);
});

test('a gesture frame at the held zoom moves the held picture by the same whole device px as a settled draw', () => {
  for (const z of [0.5, 0.75, 1, 2]) {
    const { r, ops } = mk();
    const cam0 = { x: 2.013, y: 1.991, z };
    r.draw(frame(cam0));
    assert.ok(r.holdFrame());
    for (const cam of [{ x: 2.017, y: 1.987, z }, { x: 2.4, y: 1.7, z }, cam0]) {
      r.draw(frame(cam, { gesture: true }));
      const m = ops.findLast(o => o[0] === 'layer')[2], d0 = worldToDevice(cam0, view), d1 = worldToDevice(cam, view);
      assert.equal(m[0], 1);
      assert.equal(m[1], d1.tx - d0.tx, `z ${z}: x shift`);
      assert.equal(m[2], d1.ty - d0.ty, `z ${z}: y shift`);
      assert.ok(Number.isInteger(m[1]) && Number.isInteger(m[2]), `z ${z}: whole device px`);
    }
  }
});

test('a gesture with nothing held, or after the canvas size changed, draws the view as usual', () => {
  const { r } = mk();
  r.draw(frame({ x: 0, y: 0, z: 1.5 }, { gesture: true }));
  assert.equal(r.stats().ways.full, 1);
  assert.ok(r.holdFrame());
  r.draw({ ...frame({ x: 0, y: 0, z: 1.7 }, { gesture: true }), view: { ...view, cssW: 900 } });
  assert.equal(r.stats().ways.full, 2); assert.equal(r.stats().ways.gesture, 0);
});
