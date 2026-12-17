// Shared code of `npm run skin` and `npm run gallery`: argument parsing, the fixture list, the base-world choice, file
// names, PNG composition, the HTML pages and the batch render (one browser for a whole batch). Pure helpers are tested
// without a browser (tools/test/skin-*.test.mjs, tools/test/gallery-*.test.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { openRenderer, ZOOMS } from '../render/render.mjs';
import { scenes as visualScenes, loadScene, comparePng, ROOT, SEED, T } from '../visual/run.mjs';
import { writeIndexes } from '../plugins-index.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

export const FALLBACK_BASE = 'agentville.fantasy';
export const BASE_OF_FALLBACK = 'agentville.base';
export const DEFAULT_ZOOM = 1;
export const GAP = 8;
const GAP_RGBA = [27, 74, 122, 255];

export { ROOT };

// ---------------------------------------------------------------- arguments

/** Parses `--name value` options. `takes` lists the allowed names; returns { opts, positional }. Throws on a bad option. */
export function parseOptions(argv, takes, usage) {
  const opts = {}, positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const k = a.slice(2);
    if (!takes.includes(k)) throw new Error(`unknown option ${a}\n${usage}`);
    if (i + 1 >= argv.length) throw new Error(`${a} needs a value\n${usage}`);
    opts[k] = argv[++i];
  }
  return { opts, positional };
}

export function parseZoom(text, d = DEFAULT_ZOOM) {
  if (text == null) return d;
  const n = Number(text);
  if (!ZOOMS.includes(n)) throw new Error(`--zoom must be one of ${ZOOMS.join(' ')}, got ${text}`);
  return n;
}

const SKIN_USAGE = 'usage: npm run skin -- <world-id> [--fixtures a,b] [--zoom 0.25|0.5|1|2] [--base <world-id>]';
export function parseSkinArgs(argv) {
  const { opts, positional } = parseOptions(argv, ['fixtures', 'zoom', 'base'], SKIN_USAGE);
  if (positional.length !== 1) throw new Error(SKIN_USAGE);
  const fixtures = opts.fixtures == null ? null : opts.fixtures.split(',').map(s => s.trim()).filter(Boolean);
  if (fixtures && !fixtures.length) throw new Error(`--fixtures needs at least one name\n${SKIN_USAGE}`);
  return { world: positional[0], fixtures, zoom: parseZoom(opts.zoom), base: opts.base ?? null };
}

const GALLERY_USAGE = 'usage: npm run gallery [-- --zoom 0.25|0.5|1|2]';
export function parseGalleryArgs(argv) {
  const { opts, positional } = parseOptions(argv, ['zoom'], GALLERY_USAGE);
  if (positional.length) throw new Error(GALLERY_USAGE);
  return { zoom: parseZoom(opts.zoom, 0.5) };
}

// ---------------------------------------------------------------- worlds and fixtures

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

export const unknownWorld = (id, mods) => `unknown world ${JSON.stringify(id)}; known worlds: ${mods.map(m => m.id).join(', ')}`;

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

export async function listWorlds() {
  writeIndexes(ROOT);
  return (await import(path.join(ROOT, 'engine/mod/registry.js'))).listMods();
}

// ---------------------------------------------------------------- names

const safe = s => String(s).replace(/[^A-Za-z0-9._-]/g, '_');
export const stem = (fixture, zoom) => `${safe(fixture)}-${zoom}`;
export const skinFiles = (fixture, zoom) => {
  const s = stem(fixture, zoom);
  return { world: `${s}.png`, base: `${s}.base.png`, diff: `${s}.diff.png`, side: `${s}.side.png` };
};
export const galleryFile = (world, fixture, zoom) => `img/${safe(world)}/${stem(fixture, zoom)}.png`;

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

/** The page of one skin run. results: [{ fixture, pixels, files, note? }] (files from skinFiles). */
export function skinPage({ world, base, zoom, results }) {
  const rows = results.map(r => {
    if (r.error) return `<figure id="${esc(r.fixture)}"><figcaption><strong>${esc(r.fixture)}</strong> at zoom ${zoom}: <span class="n">render failed: ${esc(r.error)}</span></figcaption></figure>`;
    const count = r.pixels === Infinity ? `size differs${r.note ? ` (${esc(r.note)})` : ''}` : `${r.pixels} pixels differ`;
    return `<figure id="${esc(r.fixture)}"><figcaption><strong>${esc(r.fixture)}</strong> at zoom ${zoom}: <span class="${r.pixels ? 'n' : 'ok'}">${count}</span></figcaption>`
      + `<a href="${esc(r.files.side)}"><img src="${esc(r.files.side)}" alt="${esc(r.fixture)}: base | ${esc(world)} | diff" loading="lazy"></a>`
      + `<small><a href="${esc(r.files.base)}">base</a> | <a href="${esc(r.files.world)}">world</a> | <a href="${esc(r.files.diff)}">diff</a></small></figure>`;
  }).join('\n');
  return `<!doctype html>\n<meta charset="utf-8"><title>skin ${esc(world)}</title><style>${STYLE}</style>\n`
    + `<h1>${esc(world)}</h1><p>Each image: base <code>${esc(base)}</code> | <code>${esc(world)}</code> | pixel diff. Zoom ${zoom}.</p>\n${rows}\n`;
}

/** The page of the gallery. cells: Map-like lookup via cell(world, fixture) -> file path, or null. */
export function galleryPage({ worlds, fixtures, zoom, cell, failures = [] }) {
  const head = `<tr><th></th>${fixtures.map(f => `<th>${esc(f)}</th>`).join('')}</tr>`;
  const body = worlds.map(w => `<tr><th scope="row">${esc(w)}</th>${fixtures.map(f => {
    const file = cell(w, f);
    return `<td>${file ? `<img src="${esc(file)}" alt="${esc(w)} / ${esc(f)}" loading="lazy"><div><code>${esc(w)}</code> ${esc(f)}</div>` : ''}</td>`;
  }).join('')}</tr>`).join('\n');
  return `<!doctype html>\n<meta charset="utf-8"><title>village gallery</title><style>${STYLE}`
    + 'table{border-collapse:collapse}td,th{padding:6px;vertical-align:top;text-align:left}th[scope=row]{position:sticky;left:0;background:#fafafa}td img{width:360px}</style>\n'
    + `<h1>Village gallery</h1><p>Rows: worlds. Columns: fixtures. Zoom ${zoom}.</p>\n<table>\n${head}\n${body}\n</table>\n${failures.length ? `<h2>Render failures</h2><ul>${failures.map(f => `<li class="n"><code>${esc(f.world)}</code> ${esc(f.fixture)}: ${esc(f.error)}</li>`).join('')}</ul>\n` : ''}`;
}

// ---------------------------------------------------------------- batch render

const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };

/** Renders worldIds x scenes with one browser. onCell(worldId, scene, png, error) is called per image; png is null when the render failed. size: { w, h }. */
export async function renderBatch({ worldIds, scenes, zoom, size, onCell }) {
  const renderer = await openRenderer({ size });
  try {
    for (const scene of scenes) {
      const snapshot = await loadScene(scene);
      for (const world of worldIds) {
        // one cell that does not settle must not lose the rest of the batch
        let png = null, error = null;
        try { png = await renderer.render(snapshot, { world, zoom, t: T, seed: SEED, focus: scene.focus }); } catch (e) { error = String(e.message).split('\n')[0].slice(0, 300); }
        await onCell(world, scene, png, error);
      }
    }
  } finally { await renderer.close(); }
}

/** `npm run skin`: world vs base on every chosen fixture -> out/skins/<id>/. Returns { dir, index, results }. */
export async function runSkin({ world, fixtures, zoom, base: requestedBase }, { out = path.join(ROOT, 'out/skins'), size, log = console.log } = {}) {
  const mods = await listWorlds();
  const base = chooseBase(world, mods, requestedBase);
  const scenes = pickScenes(listScenes(), fixtures);
  const dir = path.join(out, world);
  fs.rmSync(dir, { recursive: true, force: true });
  const pngs = new Map(), results = [];
  await renderBatch({ worldIds: [world, base], scenes, zoom, size, onCell: (id, scene, png, error) => {
    const slot = pngs.get(scene.name) ?? {}; pngs.set(scene.name, slot);
    const key = id === world && !slot.world && !slot.worldError ? 'world' : 'base';
    slot[key] = png; if (error) slot[`${key}Error`] = `${id}: ${error}`;
  } });
  for (const scene of scenes) {
    const { world: w, base: b, worldError, baseError } = pngs.get(scene.name);
    const files = skinFiles(scene.name, zoom);
    if (!w || !b) {
      const error = [worldError, baseError].filter(Boolean).join('; ');
      results.push({ fixture: scene.name, error, files });
      log(`${scene.name.padEnd(18)} zoom ${zoom}  FAILED  ${error}`);
      continue;
    }
    const cmp = comparePng(w, b);
    write(path.join(dir, files.world), w);
    write(path.join(dir, files.base), b);
    if (cmp.diff) write(path.join(dir, files.diff), cmp.diff);
    write(path.join(dir, files.side), composeSideBySide([b, w, cmp.diff]));
    results.push({ fixture: scene.name, pixels: cmp.pixels, note: cmp.note, files });
    log(`${scene.name.padEnd(18)} zoom ${zoom}  ${cmp.pixels === Infinity ? `size differs (${cmp.note})` : `${cmp.pixels} pixels differ`}`);
  }
  const index = path.join(dir, 'index.html');
  write(index, skinPage({ world, base, zoom, results }));
  return { dir, index, base, results };
}

/** `npm run gallery`: every registered world x every fixture -> out/gallery/. */
export async function runGallery({ zoom }, { out = path.join(ROOT, 'out/gallery'), size = { w: 800, h: 520 }, log = console.log } = {}) {
  const mods = await listWorlds();
  const worlds = mods.map(m => m.id);
  const scenes = listScenes();
  fs.rmSync(out, { recursive: true, force: true });
  const done = new Set(), failures = [];
  await renderBatch({ worldIds: worlds, scenes, zoom, size, onCell: (id, scene, png, error) => {
    if (!png) { failures.push({ world: id, fixture: scene.name, error }); log(`${id.padEnd(22)} ${scene.name.padEnd(18)} FAILED  ${error}`); return; }
    const rel = galleryFile(id, scene.name, zoom);
    write(path.join(out, rel), png);
    done.add(rel);
    log(`${id.padEnd(22)} ${scene.name.padEnd(18)} ${png.length} bytes`);
  } });
  const index = path.join(out, 'index.html');
  write(index, galleryPage({ worlds, fixtures: scenes.map(s => s.name), zoom, cell: (w, f) => done.has(galleryFile(w, f, zoom)) ? galleryFile(w, f, zoom) : null, failures }));
  return { dir: out, index, images: done.size, failures };
}

export { PNG };
