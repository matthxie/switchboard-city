// `npm run preview`: render a plugin of any kind on the fixtures beside its base, with a pixel diff and a side-by-side
// image, or (`npm run preview -- gallery`) every plugin of the picture kinds on every fixture. What a kind renders comes
// from its previewPlan in tools/kinds.mjs. `npm run skin` and `npm run gallery` are presets of this. Pure helpers are
// tested without a browser (tools/test/preview-lib.test.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { openRenderer, ZOOMS } from '../render/render.mjs';
import { scenes as visualScenes, loadScene, comparePng, ROOT, SEED, T } from '../visual/run.mjs';
import { writeIndexes, listPluginDirs } from '../plugins-index.mjs';
import { KINDS, getKind, kindNames } from '../kinds.mjs';
import { parseArgs } from '../plugins/args.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

export const DEFAULT_ZOOM = 1;
export const GALLERY_ZOOM = 0.5;
export const GAP = 8;
const GAP_RGBA = [27, 74, 122, 255];
export const OUT = path.join(ROOT, 'out/preview');
/** Said when a plan needs a render option that tools/render does not apply yet (the page reports what it applied). */
export const RENDER_OVERLAYS_MISSING = 'tools/render does not apply overlays yet: render(snapshot, { overlays: [{ id, options }] }) must pass them to '
  + 'createVillage in tools/render/page.html and list their ids in the summary (docs/plugins.md, "The render contract")';

export { ROOT, PNG };

// ---------------------------------------------------------------- arguments

export function parseZoom(text, d = DEFAULT_ZOOM) {
  if (text == null) return d;
  const n = Number(text);
  if (!ZOOMS.includes(n)) throw new Error(`--zoom must be one of ${ZOOMS.join(' ')}, got ${text}`);
  return n;
}

export const PREVIEW_USAGE = `usage: npm run preview -- <kind> <id> [--fixtures a,b] [--zoom ${ZOOMS.join('|')}] [--base <id>]
       npm run preview -- gallery [--zoom ${ZOOMS.join('|')}]
kinds: ${kindNames().join(', ')}`;

/** `<kind> <id> [options]` or `gallery [--zoom z]`. Returns { mode: 'plugin', kind, id, fixtures, zoom, base } or { mode: 'gallery', zoom }. */
export function parsePreviewArgs(argv, usage = PREVIEW_USAGE, env) {
  const { opts, positional } = parseArgs(argv, { values: ['fixtures', 'zoom', 'base'] }, usage, env);
  if (positional[0] === 'gallery') {
    if (positional.length !== 1 || opts.fixtures != null || opts.base != null) throw new Error(`gallery takes only --zoom\n${usage}`);
    return { mode: 'gallery', zoom: parseZoom(opts.zoom, GALLERY_ZOOM) };
  }
  if (positional.length !== 2) throw new Error(usage);
  const kind = getKind(positional[0]).kind;
  const fixtures = opts.fixtures == null ? null : opts.fixtures.split(',').map(s => s.trim()).filter(Boolean);
  if (fixtures && !fixtures.length) throw new Error(`--fixtures needs at least one name\n${usage}`);
  return { mode: 'plugin', kind, id: positional[1], fixtures, zoom: parseZoom(opts.zoom), base: opts.base ?? null };
}

// ---------------------------------------------------------------- fixtures

/** Every fixtures/engine/*.json that is a snapshot (not *.layout.json), then the Switchboard roster. Sorted by name. */
export function listScenes(root = ROOT) {
  const dir = path.join(root, 'fixtures/engine');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.endsWith('.layout.json')).sort();
  const list = files.map(f => {
    const name = f.slice(0, -5);
    return { name, file: path.join(dir, f), ...(name.startsWith('harbour') ? { focus: 'dock' } : {}) };
  });
  const roster = visualScenes(root).find(s => s.adapter);
  if (roster) list.push(roster);
  return list;
}

export function pickScenes(all, names) {
  if (!names) return all;
  const missing = names.filter(n => !all.some(s => s.name === n));
  if (missing.length) throw new Error(`unknown fixture ${missing.join(', ')}; known fixtures: ${all.map(s => s.name).join(', ')}`);
  return names.map(n => all.find(s => s.name === n));
}

// ---------------------------------------------------------------- names

const safe = s => String(s).replace(/[^A-Za-z0-9._-]/g, '_');
export const stem = (fixture, zoom) => `${safe(fixture)}-${zoom}`;
/** The files of one fixture: the plugin's render, the base, the diff and base | plugin | diff side by side. */
export const previewFiles = (fixture, zoom) => {
  const s = stem(fixture, zoom);
  return { plugin: `${s}.png`, base: `${s}.base.png`, diff: `${s}.diff.png`, side: `${s}.side.png` };
};
export const galleryFile = (row, fixture, zoom) => `img/${safe(row)}/${stem(fixture, zoom)}.png`;
export const previewDir = (kind, id, out = OUT) => path.join(out, safe(kind), safe(id));

// ---------------------------------------------------------------- PNG

/** Lays equal-sized PNG buffers (null = blank) side by side with a gap. Returns a PNG buffer. */
export function composeSideBySide(bufs) {
  const imgs = bufs.map(b => b && PNG.sync.read(b));
  const ref = imgs.find(Boolean);
  if (!ref) throw new Error('composeSideBySide: no image');
  const { width: w, height: h } = ref;
  const out = new PNG({ width: w * imgs.length + GAP * (imgs.length - 1), height: h });
  for (let i = 0; i < out.data.length; i += 4) out.data.set(GAP_RGBA, i);
  imgs.forEach((img, n) => {
    if (!img) return;
    if (img.width !== w || img.height !== h) throw new Error(`composeSideBySide: image ${n} is ${img.width}x${img.height}, expected ${w}x${h}`);
    PNG.bitblt(img, out, 0, 0, w, h, n * (w + GAP), 0);
  });
  return PNG.sync.write(out);
}

// ---------------------------------------------------------------- HTML

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STYLE = 'body{font:14px/1.4 system-ui,sans-serif;margin:16px;background:#fafafa;color:#222}img{display:block;max-width:100%}'
  + 'figure{margin:0 0 24px}figcaption{margin-bottom:4px}code{font-size:13px}.n{color:#a00}.ok{color:#070}';

/** The page of one preview. base: the base label, or null (no comparison). results: [{ fixture, pixels, note?, error?, files }]. */
export function previewPage({ kind, id, base, zoom, results }) {
  const rows = results.map(r => {
    const head = `<figcaption><strong>${esc(r.fixture)}</strong> at zoom ${zoom}`;
    if (r.error) return `<figure id="${esc(r.fixture)}">${head}: <span class="n">render failed: ${esc(r.error)}</span></figcaption></figure>`;
    if (base == null) return `<figure id="${esc(r.fixture)}">${head}</figcaption><a href="${esc(r.files.plugin)}"><img src="${esc(r.files.plugin)}" alt="${esc(r.fixture)}" loading="lazy"></a></figure>`;
    const count = r.pixels === Infinity ? `size differs${r.note ? ` (${esc(r.note)})` : ''}` : `${r.pixels} pixels differ`;
    return `<figure id="${esc(r.fixture)}">${head}: <span class="${r.pixels ? 'n' : 'ok'}">${count}</span></figcaption>`
      + `<a href="${esc(r.files.side)}"><img src="${esc(r.files.side)}" alt="${esc(r.fixture)}: base | ${esc(id)} | diff" loading="lazy"></a>`
      + `<small><a href="${esc(r.files.base)}">base</a> | <a href="${esc(r.files.plugin)}">${esc(kind)}</a> | <a href="${esc(r.files.diff)}">diff</a></small></figure>`;
  }).join('\n');
  const intro = base == null ? `Each image: <code>${esc(id)}</code> on one fixture. Zoom ${zoom}.`
    : `Each image: base <code>${esc(base)}</code> | <code>${esc(id)}</code> | pixel diff. Zoom ${zoom}.`;
  return `<!doctype html>\n<meta charset="utf-8"><title>${esc(kind)} ${esc(id)}</title><style>${STYLE}</style>\n`
    + `<h1>${esc(kind)} ${esc(id)}</h1><p>${intro}</p>\n${rows}\n`;
}

/** The gallery page. rows: labels; cell(row, fixture) -> file path or null; notes: lines shown above the table. */
export function galleryPage({ rows, fixtures, zoom, cell, failures = [], notes = [] }) {
  const head = `<tr><th></th>${fixtures.map(f => `<th>${esc(f)}</th>`).join('')}</tr>`;
  const body = rows.map(w => `<tr><th scope="row">${esc(w)}</th>${fixtures.map(f => {
    const file = cell(w, f);
    return `<td>${file ? `<img src="${esc(file)}" alt="${esc(w)} / ${esc(f)}" loading="lazy"><div><code>${esc(w)}</code> ${esc(f)}</div>` : ''}</td>`;
  }).join('')}</tr>`).join('\n');
  return `<!doctype html>\n<meta charset="utf-8"><title>village gallery</title><style>${STYLE}`
    + 'table{border-collapse:collapse}td,th{padding:6px;vertical-align:top;text-align:left}th[scope=row]{position:sticky;left:0;background:#fafafa}td img{width:360px}</style>\n'
    + `<h1>Village gallery</h1><p>Rows: plugins. Columns: fixtures. Zoom ${zoom}.</p>\n${notes.map(n => `<p class="n">${esc(n)}</p>\n`).join('')}<table>\n${head}\n${body}\n</table>\n`
    + (failures.length ? `<h2>Render failures</h2><ul>${failures.map(f => `<li class="n"><code>${esc(f.row)}</code> ${esc(f.fixture)}: ${esc(f.error)}</li>`).join('')}</ul>\n` : '');
}

// ---------------------------------------------------------------- batch render

const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
const firstLine = e => String(e.message).split('\n')[0].slice(0, 300);

/** True when a render applied what the options asked for (the page lists the overlays it mounted). */
export const applied = (render, info) => !render.overlays?.length || Array.isArray(info.overlays);

/**
 * Renders variants x scenes with one browser. variants: [{ key, render }] (render: extra render options, like { world }
 * or { overlays }). A scene is { name, file, focus?, adapter? } (tools/visual/run.mjs loadScene) or has load() -> snapshot.
 * onCell(key, scene, png, error) is called per image; png is null when the render failed. size: { w, h }.
 */
export async function renderBatch({ variants, scenes, zoom, size, onCell }) {
  const renderer = await openRenderer({ size });
  try {
    for (const scene of scenes) {
      let snapshot, loadError = null;
      try { snapshot = scene.load ? await scene.load() : await loadScene(scene); } catch (e) { loadError = firstLine(e); }
      for (const v of variants) {
        // one cell that does not settle must not lose the rest of the batch
        let png = null, error = loadError;
        if (!error) {
          try {
            const info = {};
            png = await renderer.render(snapshot, { ...v.render, zoom, t: T, seed: SEED, focus: scene.focus, offset: scene.offset, info });
            if (!applied(v.render, info)) { png = null; error = RENDER_OVERLAYS_MISSING; }
          } catch (e) { error = firstLine(e); }
        }
        await onCell(v.key, scene, png, error);
      }
    }
  } finally { await renderer.close(); }
}

/**
 * `npm run preview -- <kind> <id>`: the plugin vs its base on every chosen fixture -> out/preview/<kind>/<id>/.
 * Returns { dir, index, base, results }.
 */
export async function runPreview({ kind: kindName, id, fixtures, zoom, base: requestedBase }, { out = OUT, size, log = console.log } = {}) {
  writeIndexes(ROOT);
  const kind = getKind(kindName);
  if (requestedBase && kind.picture !== 'world') throw new Error(`--base is for worlds; a ${kind.kind} is compared with ${kind.picture === 'overlay' ? 'the render without it' : 'nothing'}`);
  const plan = await kind.previewPlan(id, { base: requestedBase });
  const scenes = pickScenes(plan.scenes ?? listScenes(), fixtures ?? plan.fixtures ?? null);
  const dir = previewDir(kind.kind, id, out);
  fs.rmSync(dir, { recursive: true, force: true });
  const variants = [{ key: 'plugin', render: plan.variant }, ...(plan.base ? [{ key: 'base', render: plan.base.render }] : [])];
  const cells = new Map(), results = [];
  await renderBatch({ variants, scenes, zoom, size, onCell: (key, scene, png, error) => {
    const slot = cells.get(scene.name) ?? {}; cells.set(scene.name, slot);
    slot[key] = png; if (error) slot[`${key}Error`] = `${key === 'plugin' ? id : plan.base.label}: ${error}`;
  } });
  for (const scene of scenes) {
    const { plugin: p, base: b, pluginError, baseError } = cells.get(scene.name);
    const files = previewFiles(scene.name, zoom);
    if (!p || (plan.base && !b)) {
      const error = [pluginError, baseError].filter(Boolean).join('; ');
      results.push({ fixture: scene.name, error, files });
      log(`${scene.name.padEnd(18)} zoom ${zoom}  FAILED  ${error}`);
      continue;
    }
    write(path.join(dir, files.plugin), p);
    if (!plan.base) { results.push({ fixture: scene.name, files }); log(`${scene.name.padEnd(18)} zoom ${zoom}  ${p.length} bytes`); continue; }
    const cmp = comparePng(p, b);
    write(path.join(dir, files.base), b);
    if (cmp.diff) write(path.join(dir, files.diff), cmp.diff);
    write(path.join(dir, files.side), composeSideBySide([b, p, cmp.diff]));
    results.push({ fixture: scene.name, pixels: cmp.pixels, note: cmp.note, files });
    log(`${scene.name.padEnd(18)} zoom ${zoom}  ${cmp.pixels === Infinity ? `size differs (${cmp.note})` : `${cmp.pixels} pixels differ`}`);
  }
  const index = path.join(dir, 'index.html');
  write(index, previewPage({ kind: kind.kind, id, base: plan.base?.label ?? null, zoom, results }));
  return { dir, index, base: plan.base?.label ?? null, results };
}

/** The gallery rows: every plugin of every kind with `gallery: true`, as { label, render }. */
export async function galleryRows(root = ROOT) {
  const rows = [];
  for (const kind of KINDS.filter(k => k.gallery)) {
    for (const id of listPluginDirs(root, kind.folder)) rows.push({ label: `${kind.kind} ${id}`, kind: kind.kind, render: (await kind.previewPlan(id)).variant });
  }
  return rows;
}

/** `npm run preview -- gallery`: every plugin of the picture kinds x every fixture -> out/preview/gallery/. */
export async function runGallery({ zoom }, { out = path.join(OUT, 'gallery'), size = { w: 800, h: 520 }, log = console.log } = {}) {
  writeIndexes(ROOT);
  const rows = await galleryRows();
  const scenes = listScenes();
  fs.rmSync(out, { recursive: true, force: true });
  const done = new Set(), failures = [], unapplied = new Set();
  await renderBatch({ variants: rows.map(r => ({ key: r.label, render: r.render })), scenes, zoom, size, onCell: (label, scene, png, error) => {
    if (error === RENDER_OVERLAYS_MISSING) { unapplied.add(label); return; }
    if (!png) { failures.push({ row: label, fixture: scene.name, error }); log(`${label.padEnd(28)} ${scene.name.padEnd(18)} FAILED  ${error}`); return; }
    const rel = galleryFile(label, scene.name, zoom);
    write(path.join(out, rel), png);
    done.add(rel);
    log(`${label.padEnd(28)} ${scene.name.padEnd(18)} ${png.length} bytes`);
  } });
  const notes = unapplied.size ? [`Not shown: ${[...unapplied].join(', ')}. ${RENDER_OVERLAYS_MISSING}.`] : [];
  for (const n of notes) log(n);
  const index = path.join(out, 'index.html');
  write(index, galleryPage({ rows: rows.map(r => r.label).filter(l => !unapplied.has(l)), fixtures: scenes.map(s => s.name), zoom,
    cell: (w, f) => done.has(galleryFile(w, f, zoom)) ? galleryFile(w, f, zoom) : null, failures, notes }));
  return { dir: out, index, images: done.size, failures, skipped: [...unapplied] };
}
