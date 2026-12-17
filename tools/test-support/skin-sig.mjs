// TEST ONLY: what a skin may and may not change in a built world (docs/skins.md).
//   layoutOf(world) -> plain data of the layout: the grid layers terrain/ground/road/lot/occ, every object's id, kind,
//                      model, footprint and position, and every village's block. A skin must never change it.
//   lookOf(world)   -> plain data of the look: every village's style and skinWorld, every object's styleKey and variant.
//   digest(value)   -> a short sha256 of its JSON.
//   buildFixture(name, { mod, edit? }) -> the world built from fixtures/engine/<name>.json (seed 7), after edit(source).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { makeView } from '../../contract/index.js';
import { toWorldInput } from '../../engine/index.js';
import { buildWorld } from '../../engine/world/build.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FIXTURES = fs.readdirSync(path.join(ROOT, 'fixtures/engine')).filter(f => f.endsWith('.json') && !f.endsWith('.layout.json')).map(f => f.slice(0, -5)).sort();

export function readFixture(name) {
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/engine', `${name}.json`), 'utf8'));
  return Array.isArray(fx.frames) ? { ...fx.frames[fx.frames.length - 1], v: fx.v } : fx;
}

export function buildFixture(name, { mod, edit = null, seed = 7 } = {}) {
  let fx = readFixture(name);
  if (edit) fx = edit(structuredClone(fx));
  const { input } = toWorldInput(makeView(fx, { now: fx.now }), { seed, salt: 'skins' });
  return buildWorld(input, { v: 1, seed, blocks: {}, lots: {} }, { mod, now: fx.now, seed });
}

const arr = a => Array.from(a ?? []);
export function layoutOf(w) {
  const g = w.grid;
  return {
    grid: { ox: g.ox, oy: g.oy, w: g.w, h: g.h, terrain: arr(g.terrain), ground: arr(g.ground), road: arr(g.road), lot: arr(g.lot), occ: arr(g.occ) },
    objects: [...w.objects.values()].map(o => [o.id, o.kind, o.model, o.w, o.h, o.tx, o.ty]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
    blocks: (w.villages || []).map(v => [v.name, v.block && { x: v.block.x, y: v.block.y, w: v.block.w, h: v.block.h }]),
  };
}
export function lookOf(w) {
  return {
    villages: (w.villages || []).map(v => [v.name, v.style ?? null, v.skinWorld ?? null]),
    objects: [...w.objects.values()].map(o => [o.id, o.styleKey ?? null, o.variant ?? null]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
  };
}
export const digest = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
