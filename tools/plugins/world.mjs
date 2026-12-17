// The world kind (worlds/<id>/, a mod; its skin is skin.js): scaffold, validator and preview hooks for tools/kinds.mjs.
// Package code is imported lazily, so tools/mod-lint.mjs can read the kind table without loading the engine.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureNames } from '../test-support/plugin-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES = path.join(REPO, 'fixtures', 'engine');
export const TEMPLATE = '_template';
export const TEMPLATE_ID = 'example.template';
const TEMPLATE_NAME = 'Example Template';
const SEED = 7;
/** The world a world without `extends` is compared with; that world itself is compared with BASE_OF_FALLBACK. */
export const FALLBACK_BASE = 'agentville.fantasy';
export const BASE_OF_FALLBACK = 'agentville.base';

const lazy = rel => import(pathToFileURL(path.join(REPO, rel)).href);
const exists = rel => fs.existsSync(path.join(REPO, rel));
const registry = () => lazy('engine/mod/registry.js');

// ---------------------------------------------------------------- new

/** Rejects ids a collaborator may not use. Returns the id. */
export async function validateNewId(id) {
  const { validateModId } = await registry();
  validateModId(id);
  if (id.startsWith('agentville.')) throw new Error(`"${id}": the agentville.* prefix is reserved for the bundled worlds; use your own, e.g. "yourname.autumn"`);
  return id;
}

const titleOf = id => id.split('.').slice(1).join(' ').split(/[-\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || id;

/** Copies worlds/_template to <root>/worlds/<id>, rewrites id, name and extends. Returns the folder. */
export async function newMod(id, { root = REPO, extendsId = 'agentville.base' } = {}) {
  await validateNewId(id);
  const parents = (await registry()).listMods().map(m => m.id);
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
  const reg = await registry();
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

/** The test a skin-only world ships with: no skin lint, and the same layout as its parent (tools/test-support/plugin-harness.mjs). */
export const skinTest = (id, parentId) => `// ${id} is a skin-only world: its skin has no lint and it lays out exactly like ${parentId} (docs/skins.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../../../engine/index.js';
import { buildWorldFor } from '../../../tools/test-support/plugin-harness.mjs';
import { layoutOf } from '../../../tools/test-support/skin-sig.mjs';

test('${id}: the skin has no lint, and the world lays out exactly like ${parentId}', async () => {
  const mod = resolveMod('${id}'), parent = resolveMod('${parentId}');
  assert.equal(mod.id, '${id}', 'the world is not registered: run npm run plugins');
  assert.deepEqual(mod.lint.map(l => l.reason), [], 'fix these in skin.js');
  assert.equal(mod.layoutId, parent.layoutId, 'not skin-only: index.js may declare only id, name, version, apiVersion, extends, skin and the parent features');
  for (const name of ['citydemo', 'six-styles']) assert.deepEqual(layoutOf(await buildWorldFor(name, mod)), layoutOf(await buildWorldFor(name, parent)), name);
});
`;

/** The kind's scaffold: `npm run new -- world <id> [--extends <id>] [--skin-only]`. */
export function scaffold(id, { root = REPO, extends: extendsId, skinOnly = false } = {}) {
  return skinOnly ? newSkinMod(id, { root, extendsId }) : newMod(id, { root, extendsId: extendsId ?? 'agentville.base' });
}

// ---------------------------------------------------------------- check

/** A mod that is not in worlds/index.js (the template) resolved the way registry.resolveMod would, for checking only. */
async function resolveUnbundled(mod) {
  const reg = await registry();
  return reg.resolveWith([mod], mod.id);   // same rules as the registry: per-level ctx.parent, M6, persist owner, lint
}

async function loadMod(id) {
  const reg = await registry();
  if (id === TEMPLATE) return resolveUnbundled((await lazy(`worlds/${TEMPLATE}/index.js`)).default);
  if (reg.listMods().some(m => m.id === id)) return reg.resolveMod(id);
  // A folder that is not in worlds/index.js yet.
  if (!exists(`worlds/${id}/index.js`)) throw new Error(`no mod "${id}": there is no worlds/${id}/index.js`);
  return resolveUnbundled((await lazy(`worlds/${id}/index.js`)).default);
}

const lintErrors = lint => lint.filter(l => l && (l.level === 'error' || l.severity === 'error'));
const lintSummary = lint => { const c = {}; for (const l of lint) c[l.kind || 'other'] = (c[l.kind || 'other'] || 0) + 1; return c; };

/**
 * Runs every invariant for one mod: the boundary lint of its folder (unless lint: false), the registry lint, and a
 * determinism run on every fixture. Returns { id, ok, problems: string[], fixtures: [{ name, sig, lint }] }. Never throws
 * for a mod fault.
 */
export async function checkMod(id, { fixtures = fixtureNames(), lint = true } = {}) {
  const problems = [], report = { id, ok: false, problems, fixtures: [] };
  const dirRel = id === TEMPLATE ? `worlds/${TEMPLATE}` : `worlds/${id}`;
  try {
    if (!exists(dirRel)) throw new Error(`no mod "${id}": there is no ${dirRel}/ folder`);
    if (lint) {
      const { checkModImports } = await lazy('tools/mod-lint.mjs');
      for (const e of checkModImports(path.join(REPO, dirRel), { root: REPO }).errors) problems.push(`boundary ${e.rule}: ${e.file}${e.spec ? ` (${e.spec})` : ''}`);
    }
    const mod = await loadMod(id);
    for (const l of mod.lint || []) problems.push(`${l.kind}: ${l.reason}`);
    const { runRules } = await lazy('engine/world/rules-phase.js');
    const { buildWorld } = await lazy('engine/world/build.js');
    const { modCtx } = await registry();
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

/** The kind's validator (the generic check adds the boundary lint and the tests). Returns { ok, problems, lines }. */
export async function validate(id) {
  const r = await checkMod(id, { lint: false });
  return { ok: r.ok, problems: r.problems, lines: r.fixtures.map(f => `${f.name.padEnd(12)} ${f.sig}  lint ${JSON.stringify(f.lint)}`) };
}

// ---------------------------------------------------------------- preview

export const unknownWorld = (id, mods) => `unknown world ${JSON.stringify(id)}; known worlds: ${mods.map(m => m.id).join(', ')}`;

/** The world to compare with: --base, else the world's `extends` parent, else agentville.fantasy; the base of that is agentville.base. */
export function chooseBase(world, mods, requested = null) {
  const byId = new Map(mods.map(m => [m.id, m]));
  if (!byId.has(world)) throw new Error(unknownWorld(world, mods));
  if (requested) {
    if (!byId.has(requested)) throw new Error(unknownWorld(requested, mods));
    return requested;
  }
  const parent = byId.get(world).extends;
  if (parent) return parent;
  return world === FALLBACK_BASE ? BASE_OF_FALLBACK : FALLBACK_BASE;
}

/** The registered worlds (regenerates the indexes first). */
export async function listWorlds() {
  (await lazy('tools/plugins-index.mjs')).writeIndexes(REPO);
  return (await registry()).listMods();
}

/** Preview plan: the world vs its base, on the engine fixtures (null = all). */
export async function previewPlan(id, { base = null } = {}) {
  const b = chooseBase(id, await listWorlds(), base);
  return { variant: { world: id }, base: { label: b, render: { world: b } }, fixtures: null };
}
