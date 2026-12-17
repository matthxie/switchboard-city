// Compat (c): a third-party world (a copy of worlds/_template with its own id) loads through registerWorlds, resolves,
// builds a town and passes the mod lint, the way a host's own mods/<id>/ folder does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { registerWorlds, resolveMod, listMods, registryLint } from '../engine/index.js';
import { checkModImports, checkHostMods, PUBLIC_FILE } from '../tools/mod-lint.mjs';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Inside the package (gitignored .tmp/) so a mod's '#agentville/mod' import resolves through package.json "imports".
const SCRATCH = path.join(PKG, '.tmp', `compat-mod-${process.pid}`);
const ID = 'acme.compat';

fs.mkdirSync(path.join(SCRATCH, 'mods'), { recursive: true });
fs.cpSync(path.join(PKG, 'worlds/_template'), path.join(SCRATCH, 'mods', ID), { recursive: true });
const indexFile = path.join(SCRATCH, 'mods', ID, 'index.js');
fs.writeFileSync(indexFile, fs.readFileSync(indexFile, 'utf8').replace("id: 'example.template'", `id: '${ID}'`).replace("name: 'Example Template'", "name: 'Acme Compat'"));
process.on('exit', () => fs.rmSync(SCRATCH, { recursive: true, force: true }));

test('the copied template loads through registerWorlds and resolves with its parent chain', async () => {
  const mod = (await import(pathToFileURL(indexFile).href)).default;
  assert.equal(mod.id, ID);
  assert.deepEqual(registerWorlds([mod]), [], 'no lint record for a valid world');
  assert.ok(listMods().some(m => m.id === ID && m.name === 'Acme Compat'));
  const resolved = resolveMod(ID);
  assert.equal(resolved.id, ID);
  assert.deepEqual(resolved.chain, [ID, 'agentville.base']);
  for (const h of ['growth', 'tier', 'capacity', 'lots', 'crowns', 'planSettlement', 'style']) assert.equal(typeof resolved.hooks[h], 'function', h);
  assert.deepEqual(resolved.lint, []);
});

test('registering the same id again, or a bad id, is skipped with a lint record and never throws', async () => {
  const mod = (await import(pathToFileURL(indexFile).href)).default;
  assert.equal(registerWorlds([mod]).length, 1, 'a duplicate id');
  assert.equal(registerWorlds([{ ...mod, id: 'Bad_Id' }]).length, 1, 'an invalid id');
  assert.ok(registryLint().length >= 2);
  assert.equal(resolveMod(ID).id, ID);
});

test('the third-party world builds a town from a frozen fixture', async () => {
  const { makeView } = await import('../contract/index.js');
  const { toWorldInput } = await import('../engine/index.js');
  const { buildWorld } = await import('../engine/world/build.js');
  const fx = JSON.parse(fs.readFileSync(path.join(PKG, 'fixtures/engine/citydemo.json'), 'utf8'));
  const mod = resolveMod(ID);
  const { input } = toWorldInput(makeView(fx, { now: fx.now }), { seed: 7, salt: 'compat' });
  const w = buildWorld(input, { v: 1, seed: 7, blocks: {}, lots: {} }, { mod, now: fx.now, seed: 7 });
  assert.ok(w.grid && w.objects.size > 0);
});

test('the copy passes the mod lint, as a world and as a host mod; an agentville.* id does not', () => {
  const dir = path.join(SCRATCH, 'mods', ID);
  assert.deepEqual(checkModImports(dir, { root: SCRATCH, publicFile: path.join(PKG, PUBLIC_FILE), firstParty: [] }).errors, []);
  assert.deepEqual(checkHostMods(SCRATCH).errors, []);
  const bad = path.join(SCRATCH, 'mods', 'agentville.mine');
  fs.cpSync(dir, bad, { recursive: true });
  fs.writeFileSync(path.join(bad, 'index.js'), fs.readFileSync(path.join(bad, 'index.js'), 'utf8').replace(`id: '${ID}'`, "id: 'agentville.mine'"));
  try { assert.ok(checkHostMods(SCRATCH).errors.some(e => e.rule === 'M4' && e.spec === 'agentville.mine')); }
  finally { fs.rmSync(bad, { recursive: true, force: true }); }
});
