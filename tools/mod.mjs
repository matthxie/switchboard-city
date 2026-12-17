#!/usr/bin/env node
// Author kit for Agentville worlds (worlds/_template/README.md).
//   node tools/mod.mjs new <id> [--extends <bundled mod id, default agentville.base>]
//   node tools/mod.mjs new <id> --skin-only --extends <a world with a skin>   (index.js with extends + skin, and skin.js)
//   node tools/mod.mjs check <id|all|_template>
//   node tools/mod.mjs shots <id> [--fixture busy] [--zoom 1] [--night] [--dry-run]   (zoom: 0.25 0.5 1 2)
// `check` and `new` are pure node: no browser, no server, no network. `shots` is the only command that opens a
// browser, and only a hidden headless one (never a visible window).
// Since the plugin tools (docs/plugins.md) this is the world preset of them: `new` is `npm run new -- world`, `check`
// is `npm run plugin -- check world` (validator, boundary lint, the world's tests); the world code lives in
// tools/plugins/world.mjs and is re-exported here for Agentville.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from './plugins/args.mjs';
import { fixtureNames } from './test-support/plugin-harness.mjs';

export { validateNewId, newMod, newSkinMod, skinTest, checkMod } from './plugins/world.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(REPO, 'fixtures', 'engine');

const lazy = rel => import(pathToFileURL(path.join(REPO, rel)).href);

// ---------------------------------------------------------------- shots

/** The plan `shots` runs. Pure, so --dry-run and the tests can print it. */
export function shotsPlan(id, { fixture = 'busy', zoom = 1, night = false, out = `out/mod-shots/${id}` } = {}) {
  if (![0.25, 0.5, 1, 2].includes(+zoom)) throw new Error('--zoom must be one of 0.25 0.5 1 2');
  if (!fixtureNames().includes(fixture)) throw new Error(`unknown fixture "${fixture}" (have: ${fixtureNames().join(', ')})`);
  const query = [`world=${id}`, `fixture=${fixture}`, `t=20`, `night=${night ? 1 : 0}`].join('&');
  return { id, out, viewport: [1200, 800], headless: true, zoom: +zoom, query,
    steps: ['serve the package with tools/static-server.mjs on a free local port', 'launch chromium headless: true (tools/render/render.mjs)',
      `render fixtures/engine/${fixture}.json with world ${id}`, 'overview.png: the home fit of the whole town', `focus-z${zoom}.png: the town centre at zoom ${zoom}`,
      'index.json: the query and the cameras', 'stop the browser and the server'] };
}

async function runShots(plan) {
  const { openRenderer, pickFrame, readJson } = await lazy('tools/render/render.mjs');
  const outDir = path.resolve(REPO, plan.out);
  fs.mkdirSync(outDir, { recursive: true });
  const snapshot = pickFrame(readJson(path.join(FIXTURES, `${plan.query.match(/fixture=([^&]+)/)[1]}.json`)));
  const night = /night=1/.test(plan.query) ? 1 : 0;
  const r = await openRenderer({ size: { w: plan.viewport[0], h: plan.viewport[1] } });
  try {
    const files = [];
    for (const [file, zoom] of [['overview.png', undefined], [`focus-z${plan.zoom}.png`, plan.zoom]]) {
      const info = {};
      fs.writeFileSync(path.join(outDir, file), await r.render(snapshot, { world: plan.id, zoom, night, t: 20, info }));
      files.push({ file, zoom: info.zoom, cam: info.cam, world: info.world });
    }
    fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ query: plan.query, files }, null, 1));
    console.log(`${files.length} shots -> ${plan.out}`);
  } finally { await r.close(); }
}

// ---------------------------------------------------------------- cli

const USAGE = `usage:
  node tools/mod.mjs new <id> [--extends <bundled mod id, default agentville.base>]
  node tools/mod.mjs new <id> --skin-only --extends <a world with a skin, e.g. agentville.fantasy>
  node tools/mod.mjs check <id|all|_template>
  node tools/mod.mjs shots <id> [--fixture busy] [--zoom 1] [--night] [--dry-run]   (zoom: 0.25 0.5 1 2)`;

async function main(argv) {
  const [cmd, arg, ...rest] = argv;
  // --dry-run is npm's own flag, so it is read only from the command line, never from npm_config_dry_run
  const dryRun = rest.includes('--dry-run');
  const { opts } = parseArgs(rest.filter(w => w !== '--dry-run'), { values: ['extends', 'fixture', 'zoom'], flags: ['skin-only', 'night'], positionals: 0 }, USAGE);
  const core = await lazy('tools/plugins/core.mjs');
  if (cmd === 'new' && arg) {
    const dest = await core.newPlugin('world', arg, { extends: opts.extends, skinOnly: opts['skin-only'] });
    console.log(`created ${path.relative(REPO, dest)}/`);
    if (opts['skin-only']) console.log(`edit ${path.relative(REPO, dest)}/skin.js (docs/skins.md); see it: npm run skin -- ${arg}`);
    console.log(`see it: npm run preview -- world ${arg}\nnext: node tools/mod.mjs check ${arg}`);
    return 0;
  }
  if (cmd === 'check' && arg) {
    const { printCheck } = await lazy('tools/plugin.mjs');
    const ids = arg === 'all' ? core.checkIds((await lazy('tools/kinds.mjs')).getKind('world')) : [arg];
    let failed = 0;
    for (const id of ids) {
      const r = await core.checkPlugin('world', id);
      printCheck(r);
      if (!r.ok) failed++;
    }
    return failed ? 1 : 0;
  }
  if (cmd === 'shots' && arg) {
    (await lazy('tools/plugins-index.mjs')).writeIndexes(REPO);
    const plan = shotsPlan(arg, { fixture: opts.fixture ?? 'busy', zoom: opts.zoom ?? 1, night: !!opts.night });
    if (dryRun) { console.log(JSON.stringify(plan, null, 2)); return 0; }
    await runShots(plan);
    return 0;
  }
  console.error(USAGE);
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(`error: ${e.message}`); process.exit(1); });
}
