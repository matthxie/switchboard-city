// The fixture and test harness of every plugin kind (docs/plugins.md). Plugin tests, the plugin validators
// (tools/plugins/*.mjs) and the preview use the same helpers:
//   loadFixture(name)                       a frozen snapshot from fixtures/engine/<name>.json (its last frame)
//   snapshot, agent, crew, project, NOW     the builders of fixtures/factories.js
//   buildWorldFor(name, worldId, opts)      the world a world plugin builds on a fixture (seed 7)
//   pluginFixtures(folder, id), fixturesIn(dir)   the sample inputs in <folder>/<id>/fixtures/*.json: [{ name, file, data }]
//   runAdapter(adapter, input)              toSnapshot twice: { view, source, problems } (contract check + determinism)
//   viewToSource(view)                      a SnapshotView as plain JSON (what the render page takes)
//   recordingCtx(), overlayFrame(), drawOverlay(overlay, opts)   an overlay draw against a fake canvas context
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { validateSnapshot } from '../../contract/index.js';
import { NOW, snapshot, agent, crew, project } from '../../fixtures/factories.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export { NOW, snapshot, agent, crew, project };

// ---------------------------------------------------------------- snapshots and worlds

/** The engine fixtures by name (fixtures/engine/*.json without the *.layout.json files), sorted. */
export function fixtureNames(root = ROOT) {
  return fs.readdirSync(path.join(root, 'fixtures/engine')).filter(f => f.endsWith('.json') && !f.endsWith('.layout.json')).map(f => f.slice(0, -5)).sort();
}

/** A frozen engine fixture as a SnapshotSource: a sequence gives its last frame. */
export async function loadFixture(name) {
  if (!fixtureNames().includes(name)) throw new Error(`unknown fixture "${name}"; known fixtures: ${fixtureNames().join(', ')}`);
  return (await import('./skin-sig.mjs')).readFixture(name);
}

/** The world `worldId` (a registered world id or a resolved mod) builds on fixture `name`. opts: { seed, edit }. */
export async function buildWorldFor(name, worldId, opts = {}) {
  const [{ resolveMod }, { buildFixture }] = await Promise.all([import('../../engine/index.js'), import('./skin-sig.mjs')]);
  const mod = typeof worldId === 'string' ? resolveMod(worldId) : worldId;
  return buildFixture(name, { ...opts, mod });
}

// ---------------------------------------------------------------- plugin sample inputs

/** <root>/<folder>/<id>/fixtures/*.json, sorted by name: [{ name, file, data }]. Empty when there is none. */
export const pluginFixtures = (folder, id, root = ROOT) => fixturesIn(path.join(root, folder, id, 'fixtures'));

/** Every *.json in a folder (a path or a file: URL, e.g. new URL('../fixtures', import.meta.url)), sorted: [{ name, file, data }]. */
export function fixturesIn(dirOrUrl) {
  const dir = dirOrUrl instanceof URL ? fileURLToPath(dirOrUrl) : dirOrUrl;
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => {
    const file = path.join(dir, f);
    return { name: f.slice(0, -5), file, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
  });
}

// ---------------------------------------------------------------- adapters

/** A SnapshotView as plain JSON: the Map byId becomes the `everyone` list again. */
export function viewToSource(view) {
  const { byId, quiet, v, ...rest } = view;
  return { ...rest, everyone: [...byId.values()] };
}

/**
 * Runs an adapter over one input, twice. Returns { view, source, problems }: problems lists what to fix (a throw, a
 * result the contract rejects, two runs that differ). opts.now defaults to input.now, else the fixtures' NOW.
 */
export function runAdapter(adapter, input, { now = input?.now ?? NOW } = {}) {
  const problems = [];
  let view = null;
  try { view = adapter.toSnapshot(input, { now }); } catch (e) { return { view, source: null, problems: [`toSnapshot threw: ${e.message}`] }; }
  if (!view || !(view.byId instanceof Map)) return { view, source: null, problems: ['toSnapshot must return a SnapshotView: build it with toSnapshotView(source, { now }) from contract/index.js'] };
  const again = adapter.toSnapshot(structuredClone(input), { now });
  if (!isDeepStrictEqual(again, view)) problems.push('not deterministic: the same input gave two different snapshots (no Date.now or Math.random; take now from opts)');
  const source = viewToSource(view);
  const { errors } = validateSnapshot({ now: view.now, agents: view.agents, projects: view.projects, dock: view.dock });
  for (const e of errors) problems.push(`the snapshot breaks the contract: ${typeof e === 'string' ? e : JSON.stringify(e)}`);
  return { view, source, problems };
}

// ---------------------------------------------------------------- overlays

const CTX_METHODS = ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'rect', 'fill', 'stroke', 'fillRect', 'strokeRect',
  'clearRect', 'fillText', 'strokeText', 'setTransform', 'translate', 'scale', 'rotate', 'quadraticCurveTo', 'bezierCurveTo', 'setLineDash', 'drawImage', 'clip'];

/** A fake 2D context that records every call as [name, ...args] in ctx.calls. Property writes (lineWidth, ...) stay on it. */
export function recordingCtx() {
  const calls = [];
  const ctx = { calls, measureText: s => ({ width: String(s).length * 6 }) };
  for (const n of CTX_METHODS) ctx[n] = (...args) => { calls.push([n, ...args]); };
  return ctx;
}

/** A stable head point for an agent id (a hash on an 800x520 canvas): every id is "drawn". */
export function fakePoint(id) {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return { x: 40 + (h % 720), y: 40 + ((h >>> 10) % 440) };
}

/** An OverlayFrame (host/village.js) for a test. over: { ctx, t, agents, points: { id: {x,y} } | (id) => point, ... }. */
export function overlayFrame({ ctx = recordingCtx(), t = 0, agents = [], points = fakePoint, w = 800, h = 520, dpr = 1, zoom = 1, selected = null } = {}) {
  const pointOf = typeof points === 'function' ? points : id => points[id] ?? null;
  return { ctx, w, h, dpr, zoom, t, agents, selected, pointOf };
}

/** Calls overlay.draw on a frame; returns the recording ctx (ctx.calls). */
export function drawOverlay(overlay, frameOpts = {}) {
  const frame = overlayFrame(frameOpts);
  overlay.draw(frame);
  return frame.ctx;
}

/**
 * The preview settings of an overlay: <root>/overlays/<id>/fixtures/preview.json, { fixtures?: string[], options?: {} }.
 * `options` are the values a host passes; each becomes a getter (key: () => value), the way overlays read host data.
 */
export function overlayPreview(id, root = ROOT) {
  const f = pluginFixtures('overlays', id, root).find(x => x.name === 'preview');
  const data = f?.data ?? {};
  return { fixtures: data.fixtures ?? null, options: data.options ?? {}, getters: asGetters(data.options ?? {}) };
}

/** { key: value } -> { key: () => value }. */
export const asGetters = opts => Object.fromEntries(Object.entries(opts).map(([k, v]) => [k, () => v]));
