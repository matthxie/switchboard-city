import test from 'node:test';
import assert from 'node:assert/strict';
import { createLighting, nightOf, MAX_POOLS, LIGHTMAP_SCALE, FLICKER_HZ } from '../lighting.js';
import { toScreen } from '../../engine/index.js';

function fakeCtx(log) {
  return { globalCompositeOperation: 'source-over', fillStyle: '', clearRect() {}, fillRect(...a) { log.push(['fill', this.globalCompositeOperation, ...a]); },
    createRadialGradient(x, y, r0, x1, y1, r) { log.push(['grad', this.globalCompositeOperation, x, y, r]); return { addColorStop() {} }; } };
}
function factory(log) { const made = []; const f = (w, h) => { const c = { width: w, height: h, ctx: fakeCtx(log), getContext() { return this.ctx; } }; made.push(c); return c; }; f.made = made; return f; }
function fakeGfx() { const calls = []; return { calls, setComposite: op => calls.push(['op', op]), image: (...a) => calls.push(['image', ...a]), rect() {} }; }
const mk = (id, model, tx, ty, extra = {}) => ({ id, kind: 'prop', model, tx, ty, w: 1, h: 1, z: 0, ...extra });
function world(objs) { return { objects: new Map(objs.map(o => [o.id, o])) }; }
const view = { cssW: 400, cssH: 300, dpr: 1 };
const cam = { x: 10, y: 10, z: 1 };

test('night curve', () => {
  assert.equal(nightOf(0), 1); assert.equal(nightOf(0.5), 0);
  assert.ok(nightOf(19 / 24) > 0 && nightOf(19 / 24) < 1);
});
test('lamps by model name produce lights; windows only when home agent resting', () => {
  const w = world([mk('l1', 'lamp', 5, 5), mk('r1', 'rock', 6, 6), mk('b1', 'timber', 8, 8, { kind: 'building', agentId: 'a', z: 20 }), mk('b2', 'timber', 9, 9, { kind: 'building', agentId: 'b', z: 20 })]);
  const L = createLighting({ world: w, createCanvas: factory([]), statusOf: id => id === 'b1' ? 'resting' : 'working' });
  const ls = L.lights();
  assert.equal(ls.filter(l => l.kind === 'lamp').length, 1);
  assert.equal(ls.filter(l => l.kind === 'window').length, 2);
  assert.ok(ls.every(l => !l.id.startsWith('b2')));
});
test('lightsFor option overrides; lanterns only at night', () => {
  const w = world([mk('x', 'brazier', 5, 5)]);
  const L = createLighting({ world: w, createCanvas: factory([]), lightsFor: o => o.model === 'brazier' ? { r: 50 } : null });
  assert.equal(L.lights().length, 1);
  const actors = new Map([['f', { id: 'f', x: 3, y: 3, lantern: true }]]);
  L.setTime(0.5); assert.equal(L.lights(null, actors).length, 1);
  L.setTime(0); assert.equal(L.lights(null, actors).length, 2);
});
test('day draws nothing; night draws the veil (source-over) then lighter at quarter resolution', () => {
  const log = [], f = factory(log), g = fakeGfx();
  const L = createLighting({ world: world([mk('l1', 'lamp', 10, 10)]), createCanvas: f });
  L.setTime(0.5); assert.equal(L.draw(g, cam, view), 0); assert.equal(g.calls.length, 0);
  L.setTime(0); assert.equal(L.draw(g, cam, view), 1);
  assert.equal(f.made[0].width, 100 + 8); assert.equal(f.made[0].height, 75 + 8);   // quarter view + one 8-cell step of the world grid
  const ops = g.calls.filter(c => c[0] === 'op').map(c => c[1]);
  assert.deepEqual(ops, ['source-over', 'lighter', 'source-over']);
  assert.ok(log.some(e => e[1] === 'destination-out'));
});
test('pool budget caps at MAX_POOLS, nearest first; rebuild only on change or 4th frame', () => {
  const objs = []; for (let i = 0; i < 700; i++) objs.push(mk('l' + i, 'lamp', 10 + (i % 20) * 0.2, 10 + Math.floor(i / 20) * 0.2));
  const log = [], L = createLighting({ world: world(objs), createCanvas: factory(log) }), g = fakeGfx();
  L.setTime(0); assert.equal(L.draw(g, cam, view), MAX_POOLS);
  const n1 = log.length; L.draw(g, cam, view); assert.equal(log.length, n1); // frame 2 cached
  L.draw(g, cam, view); L.draw(g, cam, view); assert.ok(log.length > n1); // frame 4 rebuilds
});
test('classic night parity: veil rgba(14,18,50,0.6*night), pool lift 0.88, lamp pool 48, resting window pool 34', async () => {
  const { veilColor, POOL_LIFT, WINDOW_R, RESTING_R } = await import('../lighting.js');
  assert.equal(veilColor(1), 'rgba(14,18,50,0.600)');
  assert.equal(veilColor(0.5), 'rgba(14,18,50,0.300)');
  assert.equal(POOL_LIFT, 0.88); assert.equal(WINDOW_R, 22); assert.equal(RESTING_R, 34);
  const L = createLighting({ world: world([mk('l1', 'lamp', 5, 5)]), createCanvas: factory([]) });
  L.setNight(1); assert.equal(L.lights()[0].r, 48);
});

// ---- panning (the pan smear): the lightmap moves with the world and flickers by sim time, not by frames drawn
const lamps = () => world([mk('l1', 'lamp', 10, 10), mk('l2', 'lamp', 12, 9), mk('l3', 'forge', 9, 12)]);
/** One draw at `c`; returns the map's draw (world rect) and the pools as world points (map px back to world px). */
function drawAt(L, log, g, c, t) {
  log.length = 0; g.calls.length = 0;
  L.setTime(0); L.draw(g, c, view, undefined, t);
  const img = g.calls.find(k => k[0] === 'image'), [, , , , , , wx0, wy0, mw, mh] = img, cell = LIGHTMAP_SCALE / c.z;
  const pools = log.filter(e => e[0] === 'grad' && e[1] === 'destination-out').map(e => [+(wx0 + e[2] * cell).toFixed(6), +(wy0 + e[3] * cell).toFixed(6), +(e[4] * cell).toFixed(6)]);
  return { rect: [wx0, wy0, mw, mh], pools, rebuilt: log.length > 0 };
}
test('pans: the lightmap sits on a grid fixed to the world, so pools keep their world place and their cells', () => {
  for (const z of [0.5, 0.75, 1, 2]) {
    const log = [], g = fakeGfx(), L = createLighting({ world: lamps(), createCanvas: factory(log) }), cell = LIGHTMAP_SCALE / z;
    let ref = null;
    for (const [dx, dy] of [[0, 0], [0.013, -0.007], [0.4, 0.3], [-3.37, 1.71], [0.0021, 0.0013]]) {
      const c = { x: 10.31 + dx, y: 9.83 + dy, z }, d = drawAt(L, log, g, c, 5);
      // the map's world origin is a whole number of 8-cell steps (the canvas's 8 px gradient dither stays put)
      assert.ok(Math.abs(d.rect[0] / (8 * cell) - Math.round(d.rect[0] / (8 * cell))) < 1e-9, `z ${z}: map x origin ${d.rect[0]} off the grid`);
      assert.ok(Math.abs(d.rect[1] / (8 * cell) - Math.round(d.rect[1] / (8 * cell))) < 1e-9);
      // it covers the view
      const s = toScreen(c.x, c.y);
      assert.ok(d.rect[0] <= s.sx - view.cssW / 2 / z && d.rect[0] + d.rect[2] >= s.sx + view.cssW / 2 / z);
      assert.ok(d.rect[1] <= s.sy - view.cssH / 2 / z && d.rect[1] + d.rect[3] >= s.sy + view.cssH / 2 / z);
      if (d.rebuilt) { if (ref) assert.deepEqual(d.pools, ref, `z ${z}: a pool moved in the world after a pan`); else ref = d.pools; }
    }
    assert.ok(ref?.length === 3);
  }
});
test('pans: a sub-pixel pan inside a grid step draws the same map, not a rebuild per drag frame', () => {
  const log = [], g = fakeGfx(), L = createLighting({ world: lamps(), createCanvas: factory(log) });
  const a = drawAt(L, log, g, { x: 10.3, y: 9.8, z: 1 }, 5);
  const b = drawAt(L, log, g, { x: 10.3 + 0.001, y: 9.8 - 0.002, z: 1 }, 5);
  assert.ok(a.rebuilt && !b.rebuilt);
  assert.deepEqual(a.rect, b.rect);
});
test('flicker follows the sim time, not the number of frames drawn (a drag draws at full rate)', () => {
  // the same time after 1 or 37 frames: the radii (flickered) equal those of a fresh lighting
  for (const n of [1, 5, 37]) {
    const log = [], g = fakeGfx(), L = createLighting({ world: lamps(), createCanvas: factory(log) });
    for (let i = 0; i < n; i++) drawAt(L, log, g, { x: 10.3, y: 9.8, z: 1 }, 7.3);
    L.release(); const d = drawAt(L, log, g, { x: 10.3, y: 9.8, z: 1 }, 7.3);
    const flog = [], F = createLighting({ world: lamps(), createCanvas: factory(flog) }), f = drawAt(F, flog, fakeGfx(), { x: 10.3, y: 9.8, z: 1 }, 7.3);
    assert.deepEqual(d.pools, f.pools, `after ${n} frames`);
  }
  // and it does flicker: another flicker step gives other radii for the flickering lamps
  const log = [], L = createLighting({ world: lamps(), createCanvas: factory(log) });
  const r1 = drawAt(L, log, fakeGfx(), { x: 10.3, y: 9.8, z: 1 }, 7.3).pools, r2 = drawAt(L, log, fakeGfx(), { x: 10.3, y: 9.8, z: 1 }, 7.3 + 1 / FLICKER_HZ).pools;
  assert.notDeepEqual(r1, r2);
  // a frame within the same flicker step rebuilds nothing
  const L3 = createLighting({ world: lamps(), createCanvas: factory(log) });
  drawAt(L3, log, fakeGfx(), { x: 10.3, y: 9.8, z: 1 }, 7.6);
  assert.equal(drawAt(L3, log, fakeGfx(), { x: 10.3, y: 9.8, z: 1 }, 7.6 + 0.1 / FLICKER_HZ).rebuilt, false);
});
