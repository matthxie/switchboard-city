// Panning leaves no stale pixel, and the picture moves with the world. A browser is needed, so it is not a *.test.mjs
// file and `npm test` does not run it; tools/visual/run.mjs runs it:  node --test tools/visual/pan.check.mjs
// The scene: a three-island roster with one island in the cyberpunk skin (monorail trains, emissive art, many night
// lights), at night and by day, at the fine ladder's 1/2, 3/4, 1x and 2x. The clock moves by the steps only (dev.step).
//  - fresh: after each pan (sub-pixel and large, the trains running), the canvas equals a draw of the same camera and
//    time with every render cache dropped (village.release).
//  - moved: a pan by whole device px gives the earlier canvas moved by that many px; a sub-pixel pan moves it by 0 or 1
//    px. This fails when something is fixed to the screen while the world moves (a lightmap grid tied to the view) or
//    when a sub-pixel camera changes which art pixels each device pixel shows (an unsnapped translation).
// The second test: on the harbour-6 town by day (critters, villagers, a V of birds, badges, labels, the message-traffic
// overlay), at dpr 1 and 2 and 3/4 to 2x, a pan moves every world-space mark by exactly as many device px as the
// picture: the agent and hull click areas, the badges, the labels, the overlay's points and the bird pixels; a HUD that
// an overlay draws at a fixed CSS point stays where it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serveStatic } from '../static-server.mjs';
import { writeIndexes } from '../plugins-index.mjs';
import { viewToSource } from '../test-support/plugin-harness.mjs';
import { ROOT } from './run.mjs';
import { worldToDevice } from '../../render/camera.js';

const SIZE = { w: 640, h: 400 };
const ZOOMS = [0.5, 0.75, 1, 2];
const NIGHTS = [1, 0];
// tile deltas: sub-pixel (a slow drag) then large ones
const PANS = [[0.013, -0.007], [0.026, -0.014], [0.039, -0.007], [0.011, 0.023], [3.37, -1.71], [-2.9, 0.6], [0, 0]];
// whole device px at every zoom of ZOOMS: (8, 4) world px is (4, 2) device px at 1/2 and (6, 3) at 3/4; (0.37, 0.21) is sub-pixel
const SHIFTS = [[8, 4], [0.37, 0.21], [-24, 16]];
// Pixels a moved canvas may differ by, inside the 16 px border: a lightmap cell or two one level off (a pool centre
// that lands on a rounding edge after the subtraction of another map origin), and at 1/2 and 3/4 a few art pixels
// whose device pixel centre falls on a texel edge (the GPU rounds those ties by their place on the canvas). Before the
// fix a pan moved thousands of pixels: the light pools slid through a grid fixed to the view, and at 1/2 and 3/4 every
// sprite dropped other rows and columns. At 1/2 a long diagonal coast in view adds up to ~200 such tie pixels, each a
// few levels off (the larger small-town islands put one there).
const MOVED_SLACK = { 0.5: 256, 0.75: 96, 1: 64, 2: 64 };
const OUT = path.join(ROOT, 'test-results/visual/pan');

async function scene() {
  const adapters = (await import(path.join(ROOT, 'adapters/index.js'))).default;
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'adapters/switchboard/fixtures/islands/islands-skins.json'), 'utf8'));
  const worlds = { ana: 'matthxie.cyberpunk' };
  return viewToSource(adapters.switchboard.toSnapshot({ ...data, worlds }, { now: data.now, islands: true, worlds }));
}

const save = (name, url) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64')); };

test('panning (sub-pixel and large, trains running, day and night, 1/2 to 2x) leaves no stale pixel and moves the picture with the world', { timeout: 600_000 }, async () => {
  writeIndexes(ROOT);
  fs.rmSync(OUT, { recursive: true, force: true });
  const snapshot = await scene();
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const server = await serveStatic({ root: ROOT, port: 0 });
  const browser = await chromium.launch({ headless: true });
  const problems = [];
  try {
    for (const night of NIGHTS) {
      const context = await browser.newContext({ viewport: { width: SIZE.w, height: SIZE.h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
      await page.goto(`${server.url}tools/render/page.html`);
      await page.waitForFunction(() => window.renderReady === true);
      await page.evaluate(([s, o]) => window.renderVillage(s, o), [snapshot, { night, fine: true, debug: true, t: 20, seed: 1 }]);
      const c = await page.evaluate(() => window.artCentre());
      for (const z of ZOOMS) {
        let x = c.x + 0.31, y = c.y - 0.17, step = 0;
        for (const [dx, dy] of PANS) {
          x += dx; y += dy; step++;
          await page.evaluate(([cam]) => window.panStep(cam, 0.25), [{ x, y, z }]);
          const r = await page.evaluate(() => window.freshDiff());
          if (r.n) {
            const id = `night${night}-z${z}-pan${step}`;
            save(`${id}-drawn.png`, r.before); save(`${id}-fresh.png`, r.fresh);
            problems.push(`${id}: ${r.n} px differ from a fresh draw (test-results/visual/pan/${id}-*.png)`);
          }
        }
        for (const [sx, sy] of SHIFTS) {
          const r = await page.evaluate(([a, b]) => window.shiftDiff(a, b), [sx, sy]);
          if (r.n > MOVED_SLACK[z]) {
            const id = `night${night}-z${z}-shift${sx},${sy}`;
            save(`${id}-before.png`, r.before); save(`${id}-after.png`, r.after);
            problems.push(`${id}: ${r.n} px did not move with the world (best offset ${r.ox},${r.oy}; allowed ${MOVED_SLACK[z]})`);
          }
        }
      }
      await context.close();
    }
  } finally { await browser.close().catch(() => {}); await server.close(); }
  assert.deepEqual(problems, []);
});

const BIRD = '#3a2f52';
const MARK_ZOOMS = [0.75, 1, 2];
// whole device px at 3/4 (and so at 1 and 2) and dpr 1 and 2, then sub-pixel ones: the camera's translation is
// rounded to whole device px, so the picture moves by 0 or 1 device px and every mark must move by exactly that too
const MARK_SHIFTS = [[8, 4], [-24, 16], [16, -8], [0.37, 0.21], [3.3, -1.7], [-0.29, 0.53]];
// At 3/4 the canvas itself does not move pixel for pixel in this scene (also before this check existed: a few hundred
// px of ground and x-ray fade at the view's edge, test-results/visual/pan); the first test bounds that on its scene.
// Here the canvas is compared at 1x and 2x, and at 3/4 only the marks and the bird pixels.
const PIXEL_ZOOMS = new Set([1, 2]);


test('a pan moves every world-space mark (click areas, badges, labels, overlay points, birds) by exactly as many device px as the picture; the HUD stays', { timeout: 600_000 }, async () => {
  writeIndexes(ROOT);
  const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/engine/harbour-6.json'), 'utf8'));
  const ids = snapshot.agents.map(a => a.id);
  // a message between each pair of neighbours in the roster: the overlay draws the ones whose two agents are in view
  const edges = ids.slice(1).map((id, i) => ({ from: ids[i], to: id }));
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const server = await serveStatic({ root: ROOT, port: 0 });
  const browser = await chromium.launch({ headless: true });
  const problems = [], seen = { birds: 0, hit: 0, badge: 0, label: 0, overlay: 0 };
  try {
    for (const dpr of [1, 2]) {
      const context = await browser.newContext({ viewport: { width: SIZE.w, height: SIZE.h }, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
      await page.goto(`${server.url}tools/render/page.html`);
      await page.waitForFunction(() => window.renderReady === true);
      await page.evaluate(([s, o]) => window.renderVillage(s, o), [snapshot, { night: 0, fine: true, debug: true, t: 20, seed: 1, zoom: 1, record: true, overlays: [{ id: 'message-traffic', options: { edges } }] }]);
      if (!(await page.evaluate(b => window.stepUntilBirds(b), BIRD))) problems.push(`dpr ${dpr}: no V of birds came into view in 160 s`);
      for (const z of MARK_ZOOMS) {
        const cam = await page.evaluate(() => window.worldMarks().cam);
        await page.evaluate(([c]) => window.panStep(c, 0), [{ ...cam, z }]);
        for (const [sx, sy] of MARK_SHIFTS) {
          const id = `dpr${dpr}-z${z}-shift${sx},${sy}`, view = { cssW: SIZE.w, cssH: SIZE.h, dpr };
          // 1. pixels, the overlay off (its lines end at agents in view only, so they come and go at the edge): the
          //    picture (critters, gulls, hulls, villagers) and the bird pixels move with the world
          await page.evaluate(() => window.showOverlays(false));
          const birdsA = await page.evaluate(b => window.colourPixels(b), BIRD), camA = (await page.evaluate(() => window.worldMarks())).cam;
          const r = await page.evaluate(([x, y]) => window.shiftDiff(x, y), [sx, sy]);
          const birdsB = await page.evaluate(b => window.colourPixels(b), BIRD), camB = (await page.evaluate(() => window.worldMarks())).cam;
          const dA = worldToDevice(camA, view), dB = worldToDevice(camB, view), ex = dB.tx - dA.tx, ey = dB.ty - dA.ty;
          const whole = Number.isInteger(sx * z * dpr) && Number.isInteger(sy * z * dpr);
          if (!Number.isInteger(ex) || !Number.isInteger(ey) || (whole && (ex !== -sx * z * dpr || ey !== -sy * z * dpr))) problems.push(`${id}: the camera moved the picture by ${ex},${ey} device px (pan ${-sx * z * dpr},${-sy * z * dpr})`);
          if (PIXEL_ZOOMS.has(z) && r.n > MOVED_SLACK[z]) {
            save(`${id}-before.png`, r.before); save(`${id}-after.png`, r.after);
            problems.push(`${id}: ${r.n} px did not move with the world (test-results/visual/pan/${id}-*.png)`);
          }
          const W = SIZE.w * dpr, H = SIZE.h * dpr, m = 16 * dpr, inB = (x, y) => x >= m && y >= m && x < W - m && y < H - m;
          const setB = new Set(birdsB), moved = birdsA.map(k => k.split(',').map(Number)).map(([x, y]) => [x + ex, y + ey]).filter(([x, y]) => inB(x, y));
          const setA = new Set(moved.map(([x, y]) => `${x},${y}`));
          const lost = moved.filter(([x, y]) => !setB.has(`${x},${y}`)).length;
          const extra = birdsB.map(k => k.split(',').map(Number)).filter(([x, y]) => inB(x, y) && inB(x - ex, y - ey) && !setA.has(`${x},${y}`)).length;
          seen.birds += moved.length;
          if (lost || extra) problems.push(`${id}: ${lost} bird px did not move with the world, ${extra} appeared`);
          // 2. marks, the overlay on: every key in both frames away from the view's edge (labels clamp and cull there)
          await page.evaluate(() => window.showOverlays(true));
          const a = await page.evaluate(() => window.worldMarks());
          await page.evaluate(([c, x, y]) => window.panStep({ ...c, x: c.x + (x / 16 + y / 8) / 2, y: c.y + (y / 8 - x / 16) / 2 }, 0), [a.cam, sx, sy]);
          const b = await page.evaluate(() => window.worldMarks());
          const d1 = worldToDevice(a.cam, view), d2 = worldToDevice(b.cam, view), fx = d2.tx - d1.tx, fy = d2.ty - d1.ty;
          const inside = ([x, y]) => x > 40 && y > 40 && x < SIZE.w - 40 && y < SIZE.h - 40;
          for (const [k, p] of Object.entries(a.marks)) {
            const q = b.marks[k];
            if (!q || !inside(p) || !inside(q)) continue;
            seen[k.split(':')[0]]++;
            const mx = (q[0] - p[0]) * dpr, my = (q[1] - p[1]) * dpr;
            if (Math.abs(mx - fx) > 1e-6 || Math.abs(my - fy) > 1e-6) problems.push(`${id}: ${k} moved ${mx.toFixed(4)},${my.toFixed(4)} device px, the world ${fx},${fy}`);
          }
          if (!(await page.evaluate(() => window.hudIntact()))) problems.push(`${id}: the fixed HUD square moved or was covered`);
        }
      }
      await context.close();
    }
  } finally { await browser.close().catch(() => {}); await server.close(); }
  for (const k of ['birds', 'hit', 'badge', 'label', 'overlay']) if (!seen[k]) problems.push(`no ${k} mark was checked: the scene lost them`);
  assert.deepEqual(problems, []);
});
