// Panning leaves no stale pixel, and the picture moves with the world. A browser is needed, so it is not a *.test.mjs
// file and `npm test` does not run it; tools/visual/run.mjs runs it:  node --test tools/visual/pan.check.mjs
// The scene: a three-island roster with one island in the cyberpunk skin (monorail trains, emissive art, many night
// lights), at night and by day, at the fine ladder's 1/2, 3/4, 1x and 2x. The clock moves by the steps only (dev.step).
//  - fresh: after each pan (sub-pixel and large, the trains running), the canvas equals a draw of the same camera and
//    time with every render cache dropped (village.release).
//  - moved: a pan by whole device px gives the earlier canvas moved by that many px; a sub-pixel pan moves it by 0 or 1
//    px. This fails when something is fixed to the screen while the world moves (a lightmap grid tied to the view) or
//    when a sub-pixel camera changes which art pixels each device pixel shows (an unsnapped translation).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serveStatic } from '../static-server.mjs';
import { writeIndexes } from '../plugins-index.mjs';
import { viewToSource } from '../test-support/plugin-harness.mjs';
import { ROOT } from './run.mjs';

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
// sprite dropped other rows and columns.
const MOVED_SLACK = { 0.5: 96, 0.75: 96, 1: 64, 2: 64 };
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
