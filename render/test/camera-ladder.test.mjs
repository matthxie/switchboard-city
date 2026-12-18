// The fine zoom ladder (camera.js FINE_ZOOMS) and the ladder forms of stepZoom, nearestZoom, clampZoom and fitCamera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FINE_ZOOMS, ZOOMS, MAP_ZOOMS, stepZoom, nearestZoom, clampZoom, fitCamera, zoomAt, cssToWorld } from '../camera.js';

const vp = { w: 1440, h: 900 };

test('ladder: ascending, holds every classic level, steps of at most 2x, 1/64 to 6x', () => {
  for (let i = 1; i < FINE_ZOOMS.length; i++) {
    assert.ok(FINE_ZOOMS[i] > FINE_ZOOMS[i - 1], `ascending at ${i}`);
    assert.ok(FINE_ZOOMS[i] / FINE_ZOOMS[i - 1] <= 2);
  }
  for (const z of [...ZOOMS, ...MAP_ZOOMS]) assert.ok(FINE_ZOOMS.includes(z), `classic level ${z}`);
  assert.equal(FINE_ZOOMS[0], 0.015625); assert.equal(FINE_ZOOMS.at(-1), 6);
  assert.ok(FINE_ZOOMS.filter(z => z >= 1).every(Number.isInteger), 'close levels are whole numbers (crisp at any dpr)');
  assert.ok(FINE_ZOOMS.filter(z => z <= 0.25).every(z => Number.isInteger(256 * z)), 'Map tiles stay whole device px');
  // below 1x the steps alternate 1.5x and 4/3x (even on a log scale: no gap and no crowding)
  const low = FINE_ZOOMS.filter(z => z <= 1);
  for (let i = 1; i < low.length; i++) assert.ok([1.5, 4 / 3].some(k => Math.abs(low[i] / low[i - 1] - k) < 1e-9), `step ${low[i - 1]} -> ${low[i]}`);
});

test('ladder: stepZoom walks every level each way and holds at the ends; between levels it steps to the next one', () => {
  let z = FINE_ZOOMS[0];
  for (const want of FINE_ZOOMS.slice(1)) { z = stepZoom(z, 1, FINE_ZOOMS); assert.equal(z, want); }
  assert.equal(stepZoom(z, 1, FINE_ZOOMS), 6);
  for (const want of FINE_ZOOMS.slice(0, -1).reverse()) { z = stepZoom(z, -1, FINE_ZOOMS); assert.equal(z, want); }
  assert.equal(stepZoom(z, -1, FINE_ZOOMS), 0.015625);
  assert.equal(stepZoom(1.4, 1, FINE_ZOOMS), 2); assert.equal(stepZoom(1.4, -1, FINE_ZOOMS), 1);
  // without a ladder the classic steps are unchanged
  assert.equal(stepZoom(0.25, 1), 1); assert.equal(stepZoom(1, -1), 0.5); assert.equal(stepZoom(4, 1), 4);
});

test('ladder: nearest level by ratio, and the range clamp', () => {
  assert.equal(nearestZoom(1.4, FINE_ZOOMS), 1); assert.equal(nearestZoom(1.42, FINE_ZOOMS), 2);
  assert.equal(nearestZoom(0.6, FINE_ZOOMS), 0.5); assert.equal(nearestZoom(0.62, FINE_ZOOMS), 0.75);
  assert.equal(nearestZoom(100, FINE_ZOOMS), 6); assert.equal(nearestZoom(0.001, FINE_ZOOMS), 0.015625);
  for (const z of FINE_ZOOMS) assert.equal(nearestZoom(z, FINE_ZOOMS), z);
  assert.equal(clampZoom(9, FINE_ZOOMS), 6); assert.equal(clampZoom(0.01, FINE_ZOOMS), 0.015625); assert.equal(clampZoom(1.3, FINE_ZOOMS), 1.3);
});

test('ladder: fit takes the largest level up to 2x that fits; the classic fit is unchanged', () => {
  const big = { ox: -100, oy: -100, w: 200, h: 200 };
  const f = fitCamera(big, vp, { zooms: FINE_ZOOMS });
  assert.ok(FINE_ZOOMS.includes(f.z) && f.z < 1);
  assert.ok(f.z >= fitCamera(big, vp).z, 'a finer ladder fits at least as close');
  assert.equal(fitCamera({ ox: 0, oy: 0, w: 10, h: 10 }, vp, { zooms: FINE_ZOOMS }).z, 2);
  assert.equal(fitCamera({ ox: 0, oy: 0, w: 10, h: 10 }, vp).z, 2);
});

test('ladder: zoomAt at any in-between zoom keeps the point under the cursor', () => {
  const cam = { x: 3, y: 4, z: 1 }, anchor = { x: 200, y: 650 }, before = cssToWorld(cam, vp, anchor.x, anchor.y);
  for (const z of [0.07, 0.3, 1.37, 5.5]) {
    const after = cssToWorld(zoomAt(cam, vp, z, anchor), vp, anchor.x, anchor.y);
    assert.ok(Math.abs(before.tx - after.tx) < 1e-9 && Math.abs(before.ty - after.ty) < 1e-9, `z ${z}`);
  }
});

test('fit: the whole archipelago of 3, 8 and 20 islands (open sea, gap 40) fits a small app window on the fine ladder, with room', async () => {
  const { toWorldInput, resolveMod } = await import('../../engine/index.js');
  const { buildWorld } = await import('../../engine/world/build.js');
  const { toSnapshotView } = await import('../../contract/index.js');
  const { tileRectScreen } = await import('../camera.js');
  const NOW = 1794484800000, all = 'ana ben cal dan eve fay gus hal ida jon kim lou max nia oto pia rex sol tia uma'.split(' ');
  for (const n of [3, 8, 20]) {
    const names = all.slice(0, n);
    const agents = names.flatMap((p, k) => Array.from({ length: 1 + (k % 7) }, (_, i) => ({ id: `${p}:${i}`, name: `${p}-${i}`, shortName: `${p}-${i}`,
      project: p, bucket: 'building', lastActivityAt: NOW - i * 60_000 })));
    const src = { now: NOW, agents, projects: names.map(name => ({ name, prs: [] })), dock: null, layout: 'apart' };
    const { input, serverId } = toWorldInput(toSnapshotView(src), { seed: 1, salt: 'fit' });
    const w = buildWorld(input, { seed: 1, blocks: {}, lots: {} }, { mod: resolveMod('agentville.fantasy'), now: NOW, seed: 1, serverId });
    const r = w.focus ?? w.bounds, win = { w: 720, h: 460 };
    const cam = fitCamera(r, win, { zooms: FINE_ZOOMS });
    const [x0, y0, x1, y1] = tileRectScreen(r);
    assert.ok((x1 - x0) * cam.z + 64 <= win.w && (y1 - y0) * cam.z + 64 <= win.h, `${n}: fits at ${cam.z} with 32 CSS px round it`);
    assert.ok(cam.z > FINE_ZOOMS[0], `${n}: with a level to spare below it`);
    for (const v of w.villages) assert.ok(v.area.x >= r.ox && v.area.y >= r.oy && v.area.x + v.area.w <= r.ox + r.w && v.area.y + v.area.h <= r.oy + r.h, `${n}: ${v.name} inside the fit`);
  }
});
