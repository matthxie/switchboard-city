// The fine zoom ladder (camera.js FINE_ZOOMS) and the ladder forms of stepZoom, nearestZoom, clampZoom and fitCamera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FINE_ZOOMS, ZOOMS, MAP_ZOOMS, stepZoom, nearestZoom, clampZoom, fitCamera, zoomAt, cssToWorld } from '../camera.js';

const vp = { w: 1440, h: 900 };

test('ladder: ascending, holds every classic level, steps of at most 2x, 1/16 to 6x', () => {
  for (let i = 1; i < FINE_ZOOMS.length; i++) {
    assert.ok(FINE_ZOOMS[i] > FINE_ZOOMS[i - 1], `ascending at ${i}`);
    assert.ok(FINE_ZOOMS[i] / FINE_ZOOMS[i - 1] <= 2);
  }
  for (const z of [...ZOOMS, ...MAP_ZOOMS]) assert.ok(FINE_ZOOMS.includes(z), `classic level ${z}`);
  assert.equal(FINE_ZOOMS[0], 0.0625); assert.equal(FINE_ZOOMS.at(-1), 6);
  assert.ok(FINE_ZOOMS.filter(z => z >= 1).every(Number.isInteger), 'close levels are whole numbers (crisp at any dpr)');
  assert.ok(FINE_ZOOMS.filter(z => z <= 0.25).every(z => Number.isInteger(256 * z)), 'Map tiles stay whole device px');
});

test('ladder: stepZoom walks every level each way and holds at the ends; between levels it steps to the next one', () => {
  let z = FINE_ZOOMS[0];
  for (const want of FINE_ZOOMS.slice(1)) { z = stepZoom(z, 1, FINE_ZOOMS); assert.equal(z, want); }
  assert.equal(stepZoom(z, 1, FINE_ZOOMS), 6);
  for (const want of FINE_ZOOMS.slice(0, -1).reverse()) { z = stepZoom(z, -1, FINE_ZOOMS); assert.equal(z, want); }
  assert.equal(stepZoom(z, -1, FINE_ZOOMS), 0.0625);
  assert.equal(stepZoom(1.4, 1, FINE_ZOOMS), 2); assert.equal(stepZoom(1.4, -1, FINE_ZOOMS), 1);
  // without a ladder the classic steps are unchanged
  assert.equal(stepZoom(0.25, 1), 1); assert.equal(stepZoom(1, -1), 0.5); assert.equal(stepZoom(4, 1), 4);
});

test('ladder: nearest level by ratio, and the range clamp', () => {
  assert.equal(nearestZoom(1.4, FINE_ZOOMS), 1); assert.equal(nearestZoom(1.42, FINE_ZOOMS), 2);
  assert.equal(nearestZoom(0.6, FINE_ZOOMS), 0.5); assert.equal(nearestZoom(0.62, FINE_ZOOMS), 0.75);
  assert.equal(nearestZoom(100, FINE_ZOOMS), 6); assert.equal(nearestZoom(0.001, FINE_ZOOMS), 0.0625);
  for (const z of FINE_ZOOMS) assert.equal(nearestZoom(z, FINE_ZOOMS), z);
  assert.equal(clampZoom(9, FINE_ZOOMS), 6); assert.equal(clampZoom(0.01, FINE_ZOOMS), 0.0625); assert.equal(clampZoom(1.3, FINE_ZOOMS), 1.3);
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
