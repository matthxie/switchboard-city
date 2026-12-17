#!/usr/bin/env node
// npm run gallery [-- --zoom 0.25|0.5|1|2]
// Renders every registered world on every fixture; writes out/gallery/index.html and its PNGs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGalleryArgs, runGallery, ROOT } from '../skin/lib.mjs';

async function main(argv) {
  let a;
  try { a = parseGalleryArgs(argv); } catch (e) { console.error(e.message); return 2; }
  const t0 = Date.now();
  const r = await runGallery(a);
  console.log(`${path.relative(ROOT, r.index)}  (${r.images} images, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (r.failures.length) console.error(`gallery: ${r.failures.length} cell(s) failed to render (listed on the page)`);
  return r.failures.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(`gallery failed: ${e.message}`); process.exit(1); });
