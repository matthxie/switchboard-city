// Skins in the engine (docs/skins.md): the kit (merge, tint, lint), the registry (skin, skinRoot, layoutId, skinFor),
// ctx.skin. The renderer side: render/test/render-skins.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applySkin, lintSkin, mixHex, tintData } from '../mod/kit/skin.js';
import { resolveMod, modCtx, skinFor, worldSkin } from '../index.js';
import { resolveWith } from '../mod/registry.js';

test('mixHex and tintData: exact integer mixing of every #rrggbb, nothing else', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHex('#102030', '#102030', 0.7), '#102030');
  assert.equal(mixHex('#ff0000', '#0000ff', 0), '#ff0000');
  assert.deepEqual(tintData({ a: '#000000', b: ['#ffffff', 'cobble', 3], c: { d: '#00ff00' } }, '#ffffff', 1),
    { a: '#ffffff', b: ['#ffffff', 'cobble', 3], c: { d: '#ffffff' } });
});

test('applySkin: objects merge, arrays replace, a tint mixes only what is inherited', () => {
  const parent = { sea: '#000000', terrain: { grass: '#000000', lawn: '#202020' }, list: ['#000000', '#000000'] };
  assert.equal(applySkin(null, parent), parent, 'a root skin is used as it is');
  assert.equal(applySkin(parent, undefined), parent);
  const out = applySkin(parent, { tint: { toward: '#ffffff', amount: 0.5 }, terrain: { grass: '#123456' }, list: ['#ffffff'] });
  assert.deepEqual(out, { sea: '#808080', terrain: { grass: '#123456', lawn: '#909090' }, list: ['#ffffff'] });
  assert.ok(!('tint' in out));
  assert.deepEqual(applySkin(parent, { tint: { toward: 'blue', amount: 2 } }), parent, 'a bad tint is ignored');
});

test('lintSkin says what to fix', () => {
  const parent = { sea: '#000000', terrain: { grass: '#000000' }, list: ['#000000', '#000000'] };
  const reasons = lintSkin({ sea: 'blue', terrian: {}, terrain: { gras: '#000000' }, list: ['#ffffff'], tint: { toward: '#fff', amount: 1 }, f: () => 1 }, parent, 'acme.x').map(l => l.reason);
  assert.ok(reasons.some(r => /skin\.sea must be a '#rrggbb' colour like the parent's "#000000", got "blue"/.test(r)), reasons.join('\n'));
  assert.ok(reasons.some(r => /skin\.terrian is not in the parent's skin: nothing reads it \(a typo\?/.test(r)));
  assert.ok(reasons.some(r => /skin\.terrain\.gras is not in the parent's skin/.test(r)));
  assert.ok(reasons.some(r => /skin\.list has 1 entries, the parent's has 2/.test(r)));
  assert.ok(reasons.some(r => /skin\.tint must be \{ toward: '#rrggbb', amount: a number from 0 to 1 \}; ignored/.test(r)));
  assert.ok(reasons.some(r => /skin\.f is a function; a skin is plain data only/.test(r)));
  assert.deepEqual(lintSkin({ sea: '#111111', terrain: { grass: '#222222' } }, parent, 'acme.x'), []);
  assert.deepEqual(lintSkin('dark', parent, 'acme.x').map(l => l.kind), ['skin']);
});

test('the registry resolves skin, skinRoot and layoutId; ctx.skin is the world skin', () => {
  const base = resolveMod('agentville.base'), fantasy = resolveMod('agentville.fantasy'), dusk = resolveMod('agentville.dusk');
  assert.equal(base.skin, null);
  assert.equal(base.skinRoot, null);
  assert.equal(fantasy.skinRoot, 'agentville.fantasy');
  assert.equal(dusk.skinRoot, 'agentville.fantasy');
  assert.ok(Object.isFrozen(dusk.skin) && Object.isFrozen(dusk.skin.families[0].roofs));
  assert.notEqual(dusk.skin.sea, fantasy.skin.sea);
  assert.deepEqual([base.layoutId, fantasy.layoutId, dusk.layoutId], ['agentville.base', 'agentville.fantasy', 'agentville.fantasy']);
  assert.equal(modCtx(dusk, { projectKey: 'p' }).skin, dusk.skin);
  assert.equal(modCtx(base, { projectKey: 'p' }).skin, null);
  // the layout's random draws are keyed on layoutId: a skin-only world draws its parent's numbers
  assert.equal(modCtx(dusk, { seed: 3, projectKey: 'p' }).rng('s')(), modCtx(fantasy, { seed: 3, projectKey: 'p' }).rng('s')());
  // a world that adds anything but a skin (or other features) keeps its own layoutId
  const own = resolveWith([{ id: 'test.rules', name: 'R', version: '0', apiVersion: 1, extends: 'agentville.fantasy', features: ['prs.loading'], rules: { holdMs: 1 } }], 'test.rules');
  const feat = resolveWith([{ id: 'test.feat', name: 'F', version: '0', apiVersion: 1, extends: 'agentville.fantasy', skin: {} }], 'test.feat');
  assert.equal(own.layoutId, 'test.rules');
  assert.equal(feat.layoutId, 'test.feat', 'without prs.loading the PRs (and so the layout) differ');
});

test('skinFor: a project draws with its own world skin only when that world shares the page skin; else null', () => {
  const fantasy = resolveMod('agentville.fantasy'), dusk = resolveMod('agentville.dusk'), base = resolveMod('agentville.base');
  assert.equal(skinFor(fantasy, 'agentville.dusk')?.id, 'agentville.dusk');
  assert.equal(skinFor(dusk, 'agentville.fantasy')?.id, 'agentville.fantasy');
  assert.equal(skinFor(fantasy, 'agentville.fantasy'), null, 'the page world: its own skin');
  assert.equal(skinFor(fantasy, 'acme.nowhere'), null, 'an unknown world');
  assert.equal(skinFor(fantasy, 'Not An Id!'), null, 'an invalid id never throws');
  assert.equal(skinFor(fantasy, 'agentville.base'), null, 'a world without a skin');
  assert.equal(skinFor(base, 'agentville.dusk'), null, 'a page world without a skin cannot read another');
  assert.equal(skinFor(fantasy, undefined), null);
  assert.equal(worldSkin('agentville.dusk'), dusk.skin);
  assert.equal(worldSkin('acme.nowhere'), null);
});

test('skinTints: the tints a skin applied along extends, root first; worldTints for the renderer', async () => {
  const { worldTints } = await import('../index.js');
  assert.deepEqual(resolveMod('agentville.fantasy').skinTints, [], 'a root skin applies no tint');
  assert.deepEqual(resolveMod('agentville.dusk').skinTints, [{ toward: '#3a3466', amount: 0.4 }]);
  assert.deepEqual(worldTints('agentville.frost'), [{ toward: '#dbe7f0', amount: 0.45 }]);
  assert.deepEqual(worldTints('no.such.world'), []);
  assert.deepEqual(worldTints('agentville.base'), [], 'a world without a skin has none');
});

test('per-island skins: each island file world reaches its own village (skinWorld), the others keep the page skin', async () => {
  await import('../../tools/test-support/ensure-mods-index.mjs');
  const fs = await import('node:fs');
  const { toWorldInput } = await import('../index.js');
  const { buildWorld } = await import('../world/build.js');
  const adapters = (await import('../../adapters/index.js')).default;
  const data = JSON.parse(fs.readFileSync(new URL('../../adapters/switchboard/fixtures/islands/islands-skins.json', import.meta.url), 'utf8'));
  const view = adapters.switchboard.toSnapshot(data, { now: data.now, islands: true });
  const { input, serverId } = toWorldInput(view, { seed: 1, salt: 'skins' });
  const w = buildWorld(input, { seed: 1, blocks: {}, lots: {} }, { mod: resolveMod('agentville.fantasy'), now: data.now, seed: 1, serverId });
  const by = Object.fromEntries(w.villages.map(v => [v.name, v]));
  assert.equal(by.ana.skinWorld, undefined, 'fantasy on a fantasy page: the page skin');
  assert.equal(by.ben.skinWorld, 'agentville.dusk');
  assert.equal(by.cal.skinWorld, 'agentville.frost');
  // the style of each island is made with its own skin: the dusk and frost roofs are their skins' colours
  const roofs = v => JSON.stringify(v.style.roof ?? v.style.pal?.roof ?? v.style);
  assert.notEqual(roofs(by.ben), roofs(by.cal));
  for (const v of w.villages) assert.ok(v.area, `${v.name}: an area (the skin covers it)`);
});
