#!/usr/bin/env node
// Author kit for Agentville worlds (worlds/_template/README.md).
//   node tools/mod.mjs new <id> [--extends <bundled mod id, default agentville.base>]
//   node tools/mod.mjs new <id> --skin-only --extends <a world with a skin>   (index.js with extends + skin, and skin.js)
//   node tools/mod.mjs check <id|all|_template>
//   node tools/mod.mjs shots <id> [--fixture busy] [--zoom 1] [--night] [--dry-run]   (zoom: 0.25 0.5 1 2)
// `check` and `new` are pure node: no browser, no server, no network. `shots` is the only command that opens a
// browser, and only a hidden headless one (never a visible window).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = path.join(REPO, 'fixtures', 'engine');
const TEMPLATE = '_template';
const TEMPLATE_ID = 'example.template', TEMPLATE_NAME = 'Example Template';
const SEED = 7;

const lazy = rel => import(pathToFileURL(path.join(REPO, rel)).href);
const exists = rel => fs.existsSync(path.join(REPO, rel));

// ---------------------------------------------------------------- new

/** Rejects ids a collaborator may not use. Returns the id. */
export async function validateNewId(id) {
  const { validateModId } = await lazy('engine/mod/registry.js');
  validateModId(id);
  if (id.startsWith('agentville.')) throw new Error(`"${id}": the agentville.* prefix is reserved for the bundled worlds; use your own, e.g. "yourname.autumn"`);
  return id;
}

const titleOf = id => id.split('.').slice(1).join(' ').split(/[-\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || id;

/** Copies worlds/_template to <root>/worlds/<id>, rewrites id, name and extends. Returns the folder. */
export async function newMod(id, { root = REPO, extendsId = 'agentville.base' } = {}) {
  await validateNewId(id);
  const parents = (await lazy('engine/mod/registry.js')).listMods().map(m => m.id);
  if (!parents.includes(extendsId)) throw new Error(`--extends must be a bundled mod: ${parents.join(', ')}`);
  const dest = path.join(root, 'worlds', id);
  if (fs.existsSync(dest)) throw new Error(`worlds/${id} already exists`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(path.join(REPO, 'worlds', TEMPLATE), dest, { recursive: true });
  const file = path.join(dest, 'index.js');
  let src = fs.readFileSync(file, 'utf8');
  src = src.replace(`id: '${TEMPLATE_ID}'`, `id: '${id}'`)
    .replace(`name: '${TEMPLATE_NAME}'`, `name: '${titleOf(id)}'`)
    .replace(/extends: 'agentville\.base'/, `extends: '${extendsId}'`);
  fs.writeFileSync(file, src);
  return dest;
}

/** A skin-only world: index.js (extends + skin, and the parent's features so the town behaves the same) and skin.js.
 *  The parent must have a skin. Returns the folder. */
export async function newSkinMod(id, { root = REPO, extendsId } = {}) {
  await validateNewId(id);
  const reg = await lazy('engine/mod/registry.js');
  const ids = reg.listMods().map(m => m.id);
  if (!extendsId || !ids.includes(extendsId)) throw new Error(`--skin-only needs --extends <a bundled world with a skin>: ${ids.join(', ')}`);
  const parent = reg.resolveMod(extendsId);
  if (!parent.skin) {
    const withSkin = ids.filter(m => { try { return Object.keys(reg.resolveMod(m).skin ?? {}).length > 0; } catch { return false; } });
    throw new Error(`--extends ${extendsId}: that world has no skin, so a skin-only world would change nothing. Extend one of: ${withSkin.join(', ')}`);
  }
  const dest = path.join(root, 'worlds', id);
  if (fs.existsSync(dest)) throw new Error(`worlds/${id} already exists`);
  fs.mkdirSync(dest, { recursive: true });
  const name = titleOf(id), features = JSON.stringify([...parent.features]).replace(/"/g, "'");
  fs.writeFileSync(path.join(dest, 'index.js'), `// ${name}: a skin-only world. It keeps every rule, hook and the whole layout of ${extendsId} and changes only
// the look (docs/skins.md). Edit skin.js. Add no rules or hooks here: a skin-only world lays out exactly like its parent.
import { SKIN } from './skin.js';

export default {
  id: '${id}', name: '${name}', version: '0.1.0', apiVersion: 1,
  extends: '${extendsId}',
  features: ${features},   // features are not inherited: these are ${extendsId}'s, so open PRs behave the same
  skin: SKIN,
};
`);
  const keys = Object.keys(parent.skin);
  fs.writeFileSync(path.join(dest, 'skin.js'), `// ${name} skin: laid over the skin of ${extendsId} key by key (objects merge, arrays replace whole lists).
// Every key and what it means: worlds/${parent.skinRoot}/skin.js. Keys of the parent's skin: ${keys.join(', ')}.
// The engine reads terrain, classes, sea and light; the rest is read by ${parent.skinRoot}'s look code.
// Plain data only. Colours are '#rrggbb'. Keep each list as long as the parent's: then only colours change.
// See it beside its parent: npm run skin -- ${id}
export const SKIN = {
  // tint: { toward: '#2b2d5e', amount: 0.25 },   // mix every colour you inherit this far toward one colour (0 none, 1 all)
  // sea: '#14365c',                                // the open sea behind the map
  // terrain: { grass: '#5a8a4a', yard: '#8a7a5a' }, // flat ground colour per terrain type name
};
export default SKIN;
`);
  fs.mkdirSync(path.join(dest, 'test'));
  fs.writeFileSync(path.join(dest, 'test', 'skin.test.mjs'), skinTest(id, extendsId));
  return dest;
}

/** The test a skin-only world ships with: no skin lint, and the same layout as its parent. */
export const skinTest = (id, parentId) => `// ${id} is a skin-only world: its skin has no lint and it lays out exactly like ${parentId} (docs/skins.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../../../engine/index.js';
import { buildFixture, layoutOf } from '../../../tools/test-support/skin-sig.mjs';

test('${id}: the skin has no lint, and the world lays out exactly like ${parentId}', () => {
  const mod = resolveMod('${id}'), parent = resolveMod('${parentId}');
  assert.equal(mod.id, '${id}', 'the world is not registered: run npm run plugins');
  assert.deepEqual(mod.lint.map(l => l.reason), [], 'fix these in skin.js');
  assert.equal(mod.layoutId, parent.layoutId, 'not skin-only: index.js may declare only id, name, version, apiVersion, extends, skin and the parent features');
  for (const name of ['citydemo', 'six-styles']) assert.deepEqual(layoutOf(buildFixture(name, { mod })), layoutOf(buildFixture(name, { mod: parent })), name);
});
`;

/** Regenerates worlds/index.js (tools/plugins-index.mjs). Returns true when the file changed. */
async function refreshIndex() {
  const m = await lazy('tools/plugins-index.mjs');
  return m.writeIndexes(REPO).includes('worlds');
}

// ---------------------------------------------------------------- check

async function importErrors(dir) {
  const { checkModImports } = await lazy('tools/mod-lint.mjs');
  return checkModImports(dir, { root: REPO }).errors;
}

/** A mod that is not in worlds/index.js (the template) resolved the way registry.resolveMod would, for checking only. */
async function resolveUnbundled(mod) {
  const reg = await lazy('engine/mod/registry.js');
  return reg.resolveWith([mod], mod.id);   // same rules as the registry: per-level ctx.parent, M6, persist owner, lint
}

async function loadMod(id) {
  const reg = await lazy('engine/mod/registry.js');
  if (id === TEMPLATE) return resolveUnbundled((await lazy(`worlds/${TEMPLATE}/index.js`)).default);
  const known = reg.listMods().some(m => m.id === id);
  if (known) return reg.resolveMod(id);
  // A folder that is not in worlds/index.js yet.
  if (!exists(`worlds/${id}/index.js`)) throw new Error(`no mod "${id}": there is no worlds/${id}/index.js`);
  return resolveUnbundled((await lazy(`worlds/${id}/index.js`)).default);
}

function fixtureNames() {
  return fs.readdirSync(FIXTURES).filter(f => f.endsWith('.json') && !f.endsWith('.layout.json')).map(f => f.slice(0, -5)).sort();
}

const lintErrors = lint => lint.filter(l => l && (l.level === 'error' || l.severity === 'error'));
const lintSummary = lint => { const c = {}; for (const l of lint) c[l.kind || 'other'] = (c[l.kind || 'other'] || 0) + 1; return c; };

/** Runs every invariant for one mod. Returns { id, ok, problems: string[], fixtures: [{ name, sig, lint }] }. Never throws for a mod fault. */
export async function checkMod(id, { fixtures = fixtureNames() } = {}) {
  const problems = [], report = { id, ok: false, problems, fixtures: [] };
  const dirRel = id === TEMPLATE ? `worlds/${TEMPLATE}` : `worlds/${id}`;
  try {
    if (!exists(dirRel)) throw new Error(`no mod "${id}": there is no ${dirRel}/ folder`);
    for (const e of await importErrors(path.join(REPO, dirRel))) problems.push(`boundary ${e.rule}: ${e.file}${e.spec ? ` (${e.spec})` : ''}`);
    const mod = await loadMod(id);
    for (const l of mod.lint || []) problems.push(`${l.kind}: ${l.reason}`);
    const { runRules } = await lazy('engine/world/rules-phase.js');
    const { buildWorld } = await lazy('engine/world/build.js');
    const { modCtx } = await lazy('engine/mod/registry.js');
    const { toWorldInput } = await lazy('engine/mod/input.js');
    const { viewFromFixture } = await lazy('contract/index.js');
    const { createHash } = await import('node:crypto');
    const h = w => createHash('sha256').update(JSON.stringify([w.sig, [...w.objects.values()].map(o => JSON.stringify(o)).sort(), w.lint])).digest('hex').slice(0, 16);
    for (const name of fixtures) {
      try {
        let fx = JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8'));
        if (fx.frames) fx = { ...fx, ...fx.frames[0] };
        const run = () => {
          const { input, serverId } = toWorldInput(viewFromFixture(fx), { seed: SEED, salt: String(SEED), env: { reduceMotion: false, zoom: 1 }, features: mod.features });
          const P = { v: 1, seed: SEED, blocks: {}, lots: {} };
          let w;
          for (let pass = 0; pass < 2; pass++) {
            const now = fx.now + pass * 1000;
            const rules = runRules(input, P, mod, { now, seed: SEED, serverId, ctxFor: key => modCtx(mod, { seed: SEED, now, projectKey: key }) });
            w = buildWorld(input, P, { mod, now, seed: SEED, serverId, rules });
          }
          return w;
        };
        const a = run(), b = run();
        if (h(a) !== h(b)) problems.push(`${name}: not deterministic (two identical runs gave different worlds)`);
        const bad = lintErrors(a.lint);
        if (bad.length) problems.push(`${name}: ${bad.length} lint error(s), first: ${JSON.stringify(bad[0]).slice(0, 200)}`);
        report.fixtures.push({ name, sig: h(a), lint: lintSummary(a.lint) });
      } catch (e) { problems.push(`${name}: threw ${e.message}`); }
    }
  } catch (e) { problems.push(`threw ${e.message}`); }
  report.ok = problems.length === 0;
  return report;
}

function modIds() {
  const dir = path.join(REPO, 'worlds');
  return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).sort();
}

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
  // `npm run mod new <id> --skin-only --extends <w>` without `--`: npm keeps those flags for itself and hands them over
  // as npm_config_* variables, so they are read from there too (only these two: --dry-run is npm's own flag)
  // (npm takes `--extends` as a bare switch and leaves its value as a loose word: that word is the parent)
  const loose = rest.filter((w, i) => !w.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--')));
  const NPM = { 'skin-only': process.env.npm_config_skin_only,
    extends: process.env.npm_config_extends === 'true' ? loose[0] : process.env.npm_config_extends };
  const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : NPM[k] && NPM[k] !== 'true' ? NPM[k] : d; };
  const flag = k => rest.includes(`--${k}`) || NPM[k] === 'true';
  await refreshIndex();   // a fresh clone has no worlds/index.js yet (it is generated); the registry imports it
  if (cmd === 'new' && arg) {
    const dest = flag('skin-only') ? await newSkinMod(arg, { extendsId: opt('extends', null) })
      : await newMod(arg, { extendsId: opt('extends', 'agentville.base') });
    await refreshIndex();
    console.log(`created ${path.relative(REPO, dest)}/`);
    if (flag('skin-only')) console.log(`edit ${path.relative(REPO, dest)}/skin.js (docs/skins.md); see it: npm run skin -- ${arg}`);
    console.log(`see it: npm run render -- fixtures/engine/busy.json out/${arg}.png --world ${arg}\nnext: node tools/mod.mjs check ${arg}`);
    return 0;
  }
  if (cmd === 'check' && arg) {
    await refreshIndex();
    const ids = arg === 'all' ? [TEMPLATE, ...modIds().filter(n => n !== TEMPLATE)] : [arg];
    let failed = 0;
    for (const id of ids) {
      const r = await checkMod(id);
      console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${id}`);
      for (const f of r.fixtures) console.log(`       ${f.name.padEnd(12)} ${f.sig}  lint ${JSON.stringify(f.lint)}`);
      for (const p of r.problems) console.log(`     - ${p}`);
      if (!r.ok) failed++;
    }
    return failed ? 1 : 0;
  }
  if (cmd === 'shots' && arg) {
    await refreshIndex();
    const plan = shotsPlan(arg, { fixture: opt('fixture', 'busy'), zoom: opt('zoom', 1), night: flag('night') });
    if (flag('dry-run')) { console.log(JSON.stringify(plan, null, 2)); return 0; }
    await runShots(plan);
    return 0;
  }
  console.error(USAGE);
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(`error: ${e.message}`); process.exit(1); });
}
