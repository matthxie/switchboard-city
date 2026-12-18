#!/usr/bin/env node
// npm run render -- <snapshot.json> <out.png> [--world id] [--zoom 0.0625..6, e.g. 0.25|0.5|1|2] [--t seconds] [--size 1200x800] [--seed n]
//                   [--night 0|1] [--frame n] [--focus dock]
// Renders any SnapshotSource (a fixture, an adapter's output JSON) to a PNG with headless Chromium.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openRenderer, parseSize, pickFrame, readJson, RENDER_ZOOMS, DEFAULT_SIZE } from './render.mjs';
import { isMain } from '../is-main.mjs';

const USAGE = 'usage: npm run render -- <snapshot.json> <out.png> [--world id] [--zoom 0.0625..6, e.g. 0.25|0.5|1|2] [--t seconds] [--size 1200x800] [--seed n] [--night 0|1] [--frame n] [--focus dock]';

export function parseArgs(argv) {
  const pos = [], o = {};
  const takes = new Set(['world', 'zoom', 't', 'size', 'seed', 'night', 'frame', 'focus']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const k = a.slice(2);
    if (!takes.has(k)) throw new Error(`unknown option ${a}\n${USAGE}`);
    if (i + 1 >= argv.length) throw new Error(`${a} needs a value\n${USAGE}`);
    o[k] = argv[++i];
  }
  if (pos.length !== 2) throw new Error(USAGE);
  const num = (k, d) => { if (o[k] == null) return d; const n = Number(o[k]); if (!Number.isFinite(n)) throw new Error(`--${k} must be a number, got ${o[k]}`); return n; };
  const zoom = num('zoom', undefined);
  if (zoom != null && !RENDER_ZOOMS.includes(zoom)) throw new Error(`--zoom must be one of ${RENDER_ZOOMS.join(' ')}`);
  return { input: pos[0], out: pos[1], world: o.world, zoom, t: num('t', 20), seed: num('seed', undefined), night: num('night', 0),
    frame: num('frame', 0), focus: o.focus, size: o.size ? parseSize(o.size) : DEFAULT_SIZE };
}

async function main() {
  let a;
  try { a = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); return 2; }
  const snapshot = pickFrame(readJson(a.input), a.frame);
  const r = await openRenderer({ size: a.size });
  try {
    const info = {};
    const png = await r.render(snapshot, { world: a.world, zoom: a.zoom, t: a.t, seed: a.seed, night: a.night, focus: a.focus, info });
    fs.mkdirSync(path.dirname(path.resolve(a.out)), { recursive: true });
    fs.writeFileSync(a.out, png);
    console.log(`${a.out}  ${png.length} bytes  world ${info.world}  zoom ${info.zoom}  villages ${info.villages.length}`);
    return 0;
  } finally { await r.close(); }
}

if (isMain(import.meta.url)) {
  main().then(c => process.exit(c), e => { console.error(`render failed: ${e.message}`); process.exit(1); });
}
