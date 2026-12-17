// The overlay kind (overlays/<id>/: default export createOverlay(opts) -> { id, draw(frame) }): validator and preview
// hooks for tools/kinds.mjs. Its preview settings are overlays/<id>/fixtures/preview.json (plugin-harness overlayPreview).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const harness = () => import('../test-support/plugin-harness.mjs');

/** The factory makes { id, draw }; draw on a fake context does not throw, balances save/restore and is deterministic. */
export async function validate(id, { root = REPO, expectedId = id } = {}) {
  const problems = [], lines = [];
  const file = path.join(root, 'overlays', id, 'index.js');
  if (!fs.existsSync(file)) return { ok: false, problems: [`there is no overlays/${id}/index.js`], lines };
  let make;
  try { make = (await import(`${pathToFileURL(file).href}?v=${Date.now()}`)).default; } catch (e) { return { ok: false, problems: [`does not load: ${e.message}`], lines }; }
  if (typeof make !== 'function') return { ok: false, problems: ['index.js must default-export a factory: createOverlay(opts) -> { id, draw(frame) } (overlays/README.md)'], lines };
  const { overlayPreview, drawOverlay } = await harness();
  const { getters } = overlayPreview(id, root);
  let overlay;
  try { overlay = make(getters); } catch (e) {
    return { ok: false, problems: [`createOverlay(options) threw: ${e.message}. Put the options a host passes in overlays/${id}/fixtures/preview.json as { "options": { ... } }`], lines };
  }
  if (overlay?.id !== expectedId) problems.push(`id is ${JSON.stringify(overlay?.id)}: set id: '${expectedId}' (the folder name)`);
  if (typeof overlay?.draw !== 'function') problems.push('the overlay must have draw(frame)');
  else {
    const run = () => drawOverlay(overlay, { t: 1.5 }).calls;
    try {
      const a = run(), b = run();
      const saves = a.filter(c => c[0] === 'save').length, restores = a.filter(c => c[0] === 'restore').length;
      if (saves !== restores) problems.push(`draw calls save() ${saves} times and restore() ${restores} times: pair them`);
      if (JSON.stringify(a) !== JSON.stringify(b)) problems.push('draw is not deterministic: draw from frame.t, never the wall clock or Math.random');
      lines.push(`draw at t=1.5: ${a.length} canvas calls`);
    } catch (e) { problems.push(`draw threw: ${e.message} (draw must not throw)`); }
  }
  return { ok: !problems.length, problems, lines };
}

/** Preview plan: the fixtures with the overlay vs the same render without it. */
export async function previewPlan(id, { root = REPO } = {}) {
  const { overlayPreview } = await harness();
  const p = overlayPreview(id, root);
  return { variant: { overlays: [{ id, options: p.options }] }, base: { label: 'no overlay', render: {} }, fixtures: p.fixtures };
}
