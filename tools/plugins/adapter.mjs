// The adapter kind (adapters/<id>/: default export { id, version, toSnapshot(input, opts) }): validator and preview
// hooks for tools/kinds.mjs. Its sample inputs are adapters/<id>/fixtures/*.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const harness = () => import('../test-support/plugin-harness.mjs');

async function load(dir) {
  const file = path.join(dir, 'index.js');
  if (!fs.existsSync(file)) throw new Error(`there is no ${path.relative(REPO, file)}`);
  return (await import(`${pathToFileURL(file).href}?v=${Date.now()}`)).default;
}

/** The interface and every sample input: the adapter's output passes the contract and is deterministic. */
export async function validate(id, { root = REPO, expectedId = id } = {}) {
  const problems = [], lines = [];
  const dir = path.join(root, 'adapters', id);
  let adapter;
  try { adapter = await load(dir); } catch (e) { return { ok: false, problems: [`does not load: ${e.message}`], lines }; }
  if (!adapter || typeof adapter !== 'object') return { ok: false, problems: ['index.js must default-export { id, version, toSnapshot } (adapters/README.md)'], lines };
  if (adapter.id !== expectedId) problems.push(`id is ${JSON.stringify(adapter.id)}: set id: '${expectedId}' (the folder name)`);
  if (typeof adapter.version !== 'string') problems.push("version must be a string, like '0.1.0'");
  if (typeof adapter.toSnapshot !== 'function') problems.push('toSnapshot(input, opts) must be a function');
  const { pluginFixtures, runAdapter } = await harness();
  const samples = pluginFixtures('adapters', id, root);
  if (!samples.length) problems.push(`no sample input: add adapters/${id}/fixtures/<name>.json with the data your product sends (check and preview run the adapter on it)`);
  if (typeof adapter.toSnapshot === 'function') {
    for (const s of samples) {
      const r = runAdapter(adapter, s.data);
      for (const p of r.problems) problems.push(`fixtures/${s.name}.json: ${p}`);
      if (r.view) lines.push(`${s.name.padEnd(12)} ${r.view.agents.length} agents, ${r.view.projects.length} projects`);
    }
  }
  return { ok: !problems.length, problems, lines };
}

/** Preview plan: the adapter's own sample inputs, rendered with the default world; there is no base. */
export async function previewPlan(id, { root = REPO } = {}) {
  const { pluginFixtures, runAdapter } = await harness();
  const samples = pluginFixtures('adapters', id, root);
  if (!samples.length) throw new Error(`adapters/${id} has no sample input: add adapters/${id}/fixtures/<name>.json`);
  const adapter = await load(path.join(root, 'adapters', id));
  const scenes = samples.map(s => ({
    name: s.name, file: s.file,
    load: async () => {
      const r = runAdapter(adapter, s.data);
      if (!r.source) throw new Error(`adapters/${id}/fixtures/${s.name}.json: ${r.problems.join('; ')}`);
      return r.source;
    },
  }));
  return { variant: {}, base: null, scenes };
}
