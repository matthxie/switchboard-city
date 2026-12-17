#!/usr/bin/env node
// npm run skin -- <world-id> [--fixtures a,b] [--zoom 0.25|0.5|1|2] [--base <world-id>]
// Renders a world across the fixtures beside its base world; writes out/skins/<id>/ (see tools/README.md).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSkinArgs, runSkin, ROOT } from './lib.mjs';

async function main(argv) {
  let a;
  try { a = parseSkinArgs(argv); } catch (e) { console.error(e.message); return 2; }
  const t0 = Date.now();
  let r;
  try { r = await runSkin(a); } catch (e) { console.error(`skin: ${e.message}`); return /^unknown (world|fixture)/.test(e.message) ? 2 : 1; }
  console.log(`base world: ${r.base}${a.world === r.base ? ' (same as the world)' : ''}`);
  console.log(`${path.relative(ROOT, r.index)}  (${r.results.length} fixtures, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const failed = r.results.filter(x => x.error).length;
  if (failed) console.error(`skin: ${failed} fixture(s) failed to render`);
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(`skin failed: ${e.message}`); process.exit(1); });
