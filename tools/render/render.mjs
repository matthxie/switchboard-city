// Headless render: a SnapshotSource -> a PNG of the village canvas, through headless Chromium (playwright-core).
//   const r = await openRenderer();
//   const png = await r.render(snapshot, { world, zoom, t, seed });   // Buffer
//   await r.close();
// The same input gives the same bytes: the clock is pinned to snapshot.now, the sim to ?t, night is off, the store is
// in memory, the viewport is a fixed size at device scale 1, and every render gets a fresh page. close() stops the server
// and the browser.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serveStatic, PACKAGE_ROOT } from '../static-server.mjs';
import { writeIndexes } from '../plugins-index.mjs';

export const DEFAULT_SIZE = { w: 1200, h: 800 };
export const ZOOMS = [0.25, 0.5, 1, 2];
/** Every zoom a render takes: the fine ladder (render/camera.js FINE_ZOOMS), which holds ZOOMS and every classic level. */
export { FINE_ZOOMS as RENDER_ZOOMS } from '../../render/index.js';
const RENDER_TIMEOUT_MS = 180_000;

/** "1200x800" -> { w, h }. */
export function parseSize(text) {
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(String(text));
  if (!m) throw new Error(`--size must look like 1200x800, got ${JSON.stringify(text)}`);
  return { w: +m[1], h: +m[2] };
}

/** A frozen fixture with `frames` (a sequence) renders its frame `frame`; any other snapshot as is. */
export function pickFrame(snapshot, frame = 0) {
  if (!snapshot.frames) return snapshot;
  const f = snapshot.frames[frame];
  if (!f) throw new Error(`the snapshot has ${snapshot.frames.length} frames, no frame ${frame}`);
  return { ...snapshot, ...f };
}

export const readJson = file => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

export async function openRenderer({ size = DEFAULT_SIZE, root = PACKAGE_ROOT } = {}) {
  writeIndexes(root); // picks up a plugin folder added since the last `npm run plugins`
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const server = await serveStatic({ root, port: 0 });
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    return {
      /** Renders one snapshot in a fresh page (sprite and tile caches live in the page, so no render depends on an earlier one);
       *  returns the PNG bytes of the canvas. opts.info receives the page's summary. */
      async render(snapshot, { world, zoom, t, seed, night, focus, offset, overlays, info } = {}) {
        const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        try {
          const page = await context.newPage();
          const problems = [];
          page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
          page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
          await page.goto(`${server.url}tools/render/page.html`);
          await page.waitForFunction(() => window.renderReady === true, null, { timeout: 30000 });
          const limit = new Promise((_, no) => setTimeout(() => no(new Error(`render: the page did not finish in ${RENDER_TIMEOUT_MS / 1000} s`)), RENDER_TIMEOUT_MS).unref());
          const summary = await Promise.race([page.evaluate(([s, o]) => window.renderVillage(s, o), [snapshot, { world, zoom, t, seed, night, focus, offset, overlays }]), limit]);
          if (problems.length) throw new Error(`render: the page reported ${problems.join('; ')}`);
          if (info) Object.assign(info, summary);
          return await page.locator('#cv').screenshot({ type: 'png', animations: 'disabled' });
        } finally { await context.close(); }
      },
      async close() { await browser.close().catch(() => {}); await server.close(); },
    };
  } catch (e) {
    await browser?.close().catch(() => {});
    await server.close();
    throw e;
  }
}

/** One-shot helper: render and close. */
export async function renderOnce(snapshot, opts = {}) {
  const r = await openRenderer({ size: opts.size });
  try { return await r.render(snapshot, opts); } finally { await r.close(); }
}
