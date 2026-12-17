// A skin changes only the look (docs/skins.md). For every frozen fixture the layout (grid terrain/ground/road/lot/occ,
// every object's id, kind, model, footprint and position, every village's block) is the same with the fantasy skin, with
// deliberately different test skins (recoloured; reshaped lists) and with a skin per project; the look is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../../../engine/index.js';
import { resolveWith } from '../../../engine/mod/registry.js';
import { FIXTURES, buildFixture, layoutOf, lookOf } from '../../../tools/test-support/skin-sig.mjs';
import { SKIN } from '../skin.js';
import { FAMILY_RULES, SKIN_POOL, TIER_PAVING } from '../style-rules.js';
import { projectStyle, validateStyle, skinOfStyle } from '../style.js';

const fantasy = resolveMod('agentville.fantasy');
const flip = c => '#' + c.slice(1).split('').reverse().join('');   // every colour changes, deterministically
const flipAll = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? flip(v) : Array.isArray(v) ? v.map(flipAll) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, flipAll(x)])) : v);
// recoloured: every colour of the fantasy skin, written out again (arrays replace, so this is a whole new palette)
const recolour = { id: 'test.recolour', name: 'Recolour', version: '0.0.0', apiVersion: 1, extends: 'agentville.fantasy', features: ['prs.loading'], skin: flipAll(SKIN) };
// reshaped: other list lengths, fewer families, other street rules: other hash picks, still a look change only
const reshaped = { id: 'test.reshaped', name: 'Reshaped', version: '0.0.0', apiVersion: 1, extends: 'agentville.fantasy', features: ['prs.loading'], skin: {
  tint: { toward: '#203040', amount: 0.5 },
  families: [...SKIN.families].reverse().slice(0, 4).map(f => ({ ...f, roofs: f.roofs.slice(0, 1), walls: [...f.walls].reverse(), accents: f.accents.slice(1),
    streets: { ...f.streets, paving: [['brick', 1]], kerb: 1, hedge: 0 } })),
  folk: { skinTones: SKIN.folk.skinTones.slice(0, 4), hair: ['#101010'] },
  tiers: { paving: { 0: ['sett'] }, lamp: {} },
} };
const RECOLOUR = resolveWith([recolour], recolour.id), RESHAPED = resolveWith([reshaped], reshaped.id);

test('the test skins resolve without lint and really differ from fantasy', () => {
  assert.deepEqual(RECOLOUR.lint, []);
  assert.ok(RESHAPED.lint.some(l => l.kind === 'skin' && /families has 4 entries, the parent's has 6/.test(l.reason)), 'a reshaped list is reported');
  assert.notEqual(RECOLOUR.skin.sea, fantasy.skin.sea);
  assert.equal(RESHAPED.skin.families.length, 4);
  assert.equal(RECOLOUR.skinRoot, 'agentville.fantasy');
});

for (const name of FIXTURES) {
  test(`${name}: the layout is the same with every skin; the look is not`, () => {
    const base = buildFixture(name, { mod: fantasy }), L = layoutOf(base);
    for (const mod of [RECOLOUR, RESHAPED, resolveMod('agentville.dusk')]) {
      const w = buildFixture(name, { mod });
      assert.deepEqual(layoutOf(w), L, `${name}: ${mod.id} changed the layout`);
      assert.notDeepEqual(lookOf(w).villages, lookOf(base).villages, `${name}: ${mod.id} did not change the look`);
    }
    // a skin per project: every other project names the dusk world (looks only)
    const per = buildFixture(name, { mod: fantasy, edit: fx => {
      const names = [...new Set(fx.agents.map(a => a.project || '—'))];
      const byName = new Map((fx.projects || []).map(p => [p.name, p]));
      fx.projects = names.map((n, i) => ({ ...(byName.get(n) ?? { name: n }), ...(i % 2 === 0 ? { world: 'agentville.dusk' } : {}) }));
      return fx;
    } });
    assert.deepEqual(layoutOf(per), L, `${name}: per-project skins changed the layout`);
    assert.ok(per.villages.some(v => v.skinWorld === 'agentville.dusk'), `${name}: no village drew with its own skin`);
    // a project without its own world keeps the page skin (its roof may still differ: the neighbour rule keeps adjacent
    // blocks apart, and a neighbour in another skin offers other roofs)
    for (const v of per.villages) {
      const b = base.villages.find(x => x.name === v.name).style;
      assert.equal(skinOfStyle(v.style), v.skinWorld ? resolveMod('agentville.dusk').skin : SKIN, `${name}: ${v.name} drew with the wrong skin`);
      assert.equal(v.style.key, b.key, `${name}: ${v.name} drew other looks (hash picks must not depend on the skin)`);
    }
  });
}

test('the skin is plain frozen data, and the derived tables are its values', () => {
  const walk = (v, p) => {
    assert.ok(Object.isFrozen(v), `${p} is frozen`);
    for (const [k, x] of Object.entries(v)) {
      assert.notEqual(typeof x, 'function', `${p}.${k}`);
      if (x && typeof x === 'object') walk(x, `${p}.${k}`);
      if (typeof x === 'string' && x.startsWith('#')) assert.match(x, /^#[0-9a-f]{6}$/, `${p}.${k}`);
    }
  };
  walk(SKIN, 'SKIN');
  assert.deepEqual(FAMILY_RULES, SKIN.families.map(f => f.streets));
  assert.equal(SKIN_POOL, SKIN.folk.skinTones);
  assert.equal(TIER_PAVING, SKIN.tiers.paving);
  assert.equal(fantasy.skin, SKIN, 'the resolved fantasy skin is the skin file itself');
});

test('a style made with a skin draws from that skin, and is valid', () => {
  const s = projectStyle('alpha', { skin: RECOLOUR.skin, tier: 2 });
  assert.equal(skinOfStyle(s), RECOLOUR.skin);
  assert.deepEqual(validateStyle(s), []);
  assert.ok(RECOLOUR.skin.families[s.family].walls.some(w => w[0] === s.wall.base), 'the wall comes from the recoloured skin');
  const d = projectStyle('alpha', { tier: 2 });
  assert.equal(skinOfStyle(d), SKIN);
  assert.equal(d.family, s.family, 'the same family is drawn: the hash draws do not depend on colours');
  assert.equal(d.key, s.key);
});
