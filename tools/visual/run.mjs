#!/usr/bin/env node
// Visual goldens: renders a fixed set of snapshots at a map zoom and a town zoom with tools/render and compares each PNG
// with tools/visual/goldens/<platform>/<scene>-<zoom>.png (pngjs + pixelmatch).
//   npm run test:visual                 compare all; writes test-results/visual/{actual,diff}/ on a mismatch; first the
//                                       determinism and pan checks (determinism.check.mjs, pan.check.mjs)
//   npm run test:visual -- busy         only the scenes whose name contains "busy"
//   npm run goldens:update              render again and rewrite the goldens of this platform
// A mismatch fails with the image name and the pixel count. Goldens are per platform (darwin, linux): Chromium on
// another OS can draw a few pixels differently. VISUAL_MAX_PIXELS (default 0) lets a platform differ by that many pixels.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import pixelmatch from 'pixelmatch';
import { openRenderer, pickFrame, readJson } from '../render/render.mjs';
import { viewToSource } from '../test-support/plugin-harness.mjs';
import { isMain } from '../is-main.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SIZE = { w: 800, h: 520 };
/** One map zoom and one town zoom per scene. */
export const ZOOMS = [{ name: 'map', zoom: 0.25 }, { name: 'town', zoom: 1 }];
export const SEED = 1;
export const T = 20;
export const PIXEL_THRESHOLD = 0.1;
/** Tiles from the middle of the harbour's area to its piers. The area is kept free for the largest harbour, far out to sea. */
export const HARBOUR_OFFSET = [12, -7.5];
export const goldenDir = (platform = process.platform) => path.join(ROOT, 'tools/visual/goldens', platform);
const RESULTS = path.join(ROOT, 'test-results/visual');

/** The fixed scenes. The Switchboard roster scene exists only when adapters/switchboard/fixtures/fake-roster.json does;
 *  the island scenes (the adapter's `islands` option, snapshot `layout: 'apart'`) only when their fixtures/islands/islands-*.json do. */
export function scenes(root = ROOT) {
  const list = ['busy', 'citydemo', 'harbour-6', 'six-styles', 'two-skins'].map(name => ({ name, file: path.join(root, 'fixtures/engine', `${name}.json`), ...(name.startsWith('harbour') ? { focus: 'dock', offset: HARBOUR_OFFSET } : {}) }));
  const roster = path.join(root, 'adapters/switchboard/fixtures/fake-roster.json');
  if (fs.existsSync(roster)) list.push({ name: 'switchboard-roster', file: roster, adapter: 'switchboard' });
  for (const n of ['1', '3', '8', '20', 'join', 'ships', 'skins']) {
    const file = path.join(root, `adapters/switchboard/fixtures/islands/islands-${n}.json`);
    if (fs.existsSync(file)) list.push({ name: `switchboard-islands-${n}`, file, adapter: 'switchboard', opts: { islands: true }, focus: 'island' });
  }
  return list;
}

/** The SnapshotSource of a scene. A roster file that is not a snapshot yet goes through its adapter (adapters/index.js). */
export async function loadScene(scene) {
  const data = readJson(scene.file);
  if (!scene.adapter || Array.isArray(data.agents)) return pickFrame(data);
  const index = (await import(path.join(ROOT, 'adapters/index.js') + '?v=' + Date.now())).default;
  const a = index[scene.adapter];
  if (typeof a?.toSnapshot !== 'function') throw new Error(`adapters/${scene.adapter}: no toSnapshot(input, opts) export (see adapters/README.md) for ${path.relative(ROOT, scene.file)}`);
  // a SnapshotView holds a Map (byId); the page gets plain JSON, so send it back as a SnapshotSource
  return viewToSource(a.toSnapshot(data, { now: data.now ?? 1794484800000, ...scene.opts }));
}

/** { pixels, diff } between two PNG buffers; pixels is Infinity when the sizes differ. */
export function comparePng(actualBuf, goldenBuf) {
  const a = PNG.sync.read(actualBuf), g = PNG.sync.read(goldenBuf);
  if (a.width !== g.width || a.height !== g.height) return { pixels: Infinity, diff: null, note: `size ${a.width}x${a.height}, golden ${g.width}x${g.height}` };
  const diff = new PNG({ width: a.width, height: a.height });
  const pixels = pixelmatch(a.data, g.data, diff.data, a.width, a.height, { threshold: PIXEL_THRESHOLD });
  return { pixels, diff: PNG.sync.write(diff) };
}

const parse = argv => ({ update: argv.includes('--update'), filters: argv.filter(a => !a.startsWith('--')) });

async function main(argv) {
  const { update, filters } = parse(argv);
  const list = scenes().filter(s => !filters.length || filters.some(f => s.name.includes(f)));
  if (!list.length) { console.error(`visual: no scene matches ${filters.join(', ')}`); return 2; }
  if (!scenes().some(s => s.adapter)) console.log('visual: note: adapters/switchboard/fixtures/fake-roster.json is not there yet, so the Switchboard scene is skipped');

  if (!update) {
    const det = spawnSync(process.execPath, ['--test', path.join(ROOT, 'tools/visual/determinism.check.mjs')], { cwd: ROOT, stdio: 'inherit' });
    if (det.status !== 0) { console.error('visual: the render is not deterministic here, so goldens cannot be compared'); return 1; }
    const pan = spawnSync(process.execPath, ['--test', path.join(ROOT, 'tools/visual/pan.check.mjs')], { cwd: ROOT, stdio: 'inherit' });
    if (pan.status !== 0) { console.error('visual: a pan left stale pixels or did not move the picture with the world (test-results/visual/pan/)'); return 1; }
  }

  const dir = goldenDir();
  if (!update && !fs.existsSync(dir)) {
    console.error(`visual: no goldens for this platform (${process.platform}) in ${path.relative(ROOT, dir)}/.\n`
      + 'Run `npm run goldens:update` on this platform and commit the PNGs. The renders were written to test-results/visual/actual/ for that.');
    fs.mkdirSync(path.join(RESULTS, 'actual'), { recursive: true });
  }
  if (!update) fs.rmSync(RESULTS, { recursive: true, force: true });
  fs.mkdirSync(update ? dir : path.join(RESULTS, 'actual'), { recursive: true });

  const max = Number(process.env.VISUAL_MAX_PIXELS || 0);
  const failures = [];
  const renderer = await openRenderer({ size: SIZE });
  try {
    for (const scene of list) {
      const snapshot = await loadScene(scene);
      for (const z of ZOOMS) {
        const id = `${scene.name}-${z.name}`;
        const png = await renderer.render(snapshot, { zoom: z.zoom, t: T, seed: SEED, focus: scene.focus, offset: scene.offset });
        const goldenFile = path.join(dir, `${id}.png`);
        if (update) { fs.writeFileSync(goldenFile, png); console.log(`updated ${path.relative(ROOT, goldenFile)}  ${png.length} bytes`); continue; }
        fs.mkdirSync(path.join(RESULTS, 'actual'), { recursive: true });
        fs.writeFileSync(path.join(RESULTS, 'actual', `${id}.png`), png);
        if (!fs.existsSync(goldenFile)) { failures.push(`${id}.png: no golden (${path.relative(ROOT, goldenFile)}); run npm run goldens:update`); continue; }
        const r = comparePng(png, fs.readFileSync(goldenFile));
        if (r.pixels > max) {
          if (r.diff) { fs.mkdirSync(path.join(RESULTS, 'diff'), { recursive: true }); fs.writeFileSync(path.join(RESULTS, 'diff', `${id}.png`), r.diff); }
          failures.push(`${id}.png: ${r.pixels === Infinity ? r.note : `${r.pixels} pixels differ`}${max ? ` (allowed ${max})` : ''}`);
        } else console.log(`ok   ${id}.png${r.pixels ? `  (${r.pixels} pixels differ, allowed ${max})` : ''}`);
      }
    }
  } finally { await renderer.close(); }

  if (failures.length) {
    console.error(`\nvisual: ${failures.length} image(s) differ from the goldens:\n${failures.map(f => `  ${f}`).join('\n')}\nDiffs: test-results/visual/diff/. If the change is wanted: npm run goldens:update and commit the PNGs.`);
    return 1;
  }
  console.log(update ? 'visual: goldens updated' : `visual: ${list.length * ZOOMS.length} image(s) match`);
  return 0;
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(`visual failed: ${e.message}`); process.exit(1); });
