// `npm run demo`: serves the package root and the demo page. Writes demo/fixtures.json (the list of fixtures/engine
// snapshots for the picker) and runs tools/plugins-index.mjs first. Port: argv[2] or $PORT or 5280.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic, PACKAGE_ROOT } from '../tools/static-server.mjs';
import { writeIndexes } from '../tools/plugins-index.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));

/** Names of the fixtures/engine/*.json files that hold a snapshot ({ agents: [...] }); layout files are skipped. */
export function listFixtures(root = PACKAGE_ROOT) {
  const dir = join(root, 'fixtures/engine');
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => f.slice(0, -5)).filter(name => {
    try { return Array.isArray(JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')).agents); } catch { return false; }
  });
}

export async function startDemo({ port = 5280 } = {}) {
  writeIndexes(PACKAGE_ROOT);
  writeFileSync(join(DIR, 'fixtures.json'), JSON.stringify(listFixtures()) + '\n');
  const s = await serveStatic({ root: PACKAGE_ROOT, port });
  return { url: `${s.url}demo/`, close: s.close };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const d = await startDemo({ port: Number(process.argv[2] || process.env.PORT || 5280) });
  console.log(`village demo at ${d.url}  (Ctrl+C to stop)`);
}
