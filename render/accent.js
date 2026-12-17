// Engine render: village accents (M4 P4). Per-village accent colour, distinct from its neighbours; the plot accent
// edge line; flags on home ridges; the accent a plaza banner must be drawn with. Pure of DOM except flagSprite's canvas.
import { toScreen } from '../engine/index.js';
import * as flagArt from './art/props/flag.js';

import { DEFAULT_PALETTE, distinctAccents, distinctPicks } from '../engine/index.js';
export { DEFAULT_PALETTE, distinctAccents, distinctPicks };

/** project -> accent for a built world (world.villages[].block, mod palette). */
export function accentsOf(world) {
  const vs = world?.villages || [];
  const pal = world?.mod?.rules?.layout?.accents;
  return distinctAccents(vs.filter(v => v.block).map(v => ({ project: v.name, ...v.block })), pal);
}

/** Plot accent edge: the diamond round each project block, in screen px. -> [{project, accent, pts:[x,y,...]}] */
export function accentEdges(world, accents = accentsOf(world)) {
  const out = [];
  for (const v of world?.villages || []) {
    const b = v.block; if (!b) continue;
    const c = [toScreen(b.x, b.y), toScreen(b.x + b.w, b.y), toScreen(b.x + b.w, b.y + b.h), toScreen(b.x, b.y + b.h)];
    out.push({ project: v.name, accent: accents.get(v.name) ?? v.accent ?? DEFAULT_PALETTE[0], pts: c.flatMap(p => [p.sx, p.sy]) });
  }
  return out;
}

const rgba = (hexc, a) => `rgba(${[1, 3, 5].map(i => parseInt(hexc.slice(i, i + 2), 16)).join(',')},${a})`;
/** One thin strip per block edge (a 2 px parallelogram, translucent so roads and grass show through). */
export function drawAccentEdges(g, edges, gview) {
  const r = gview?.rect;
  for (const e of edges) {
    const p = e.pts, col = /^#[0-9a-f]{6}$/i.test(e.accent) ? rgba(e.accent, 0.55) : e.accent;
    if (r) {
      const xs = [p[0], p[2], p[4], p[6]], ys = [p[1], p[3], p[5], p[7]];
      if (Math.max(...xs) < r[0] || Math.min(...xs) > r[2] || Math.max(...ys) < r[1] || Math.min(...ys) > r[3]) continue;
    }
    for (let i = 0; i < 4; i++) {
      const x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[((i + 1) % 4) * 2], y1 = p[((i + 1) % 4) * 2 + 1];
      g.poly([x0, y0, x1, y1, x1, y1 + 2, x0, y0 + 2], col);
    }
  }
}

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const homesOnly = o => o && o.kind === 'building' && (o.data?.agentId != null || o.home === true);

/**
 * Flag positions on home ridges. objs: iterable of world objects (buildings with data.agentId are homes; pass `all` true
 * to flag every building). entryOf(obj) -> sprite entry { anchors: { ridge: {x, y} }, pivot: {x, y} } or null (skipped
 * until the sprite is ready). accents: Map project -> accent (default accentsOf(world)).
 * -> [{x, y, accent, phase}] in 1x world screen px (x, y = staff foot).
 */
export function ridgeFlags(objs, entryOf, accents, all = false) {
  const out = [];
  for (const o of objs || []) {
    if (!(all ? o?.kind === 'building' : homesOnly(o))) continue;
    const e = entryOf?.(o), rg = e?.anchors?.ridge;
    if (!rg || !e.pivot) continue;
    const n = toScreen(o.tx, o.ty);
    out.push({ x: n.sx + rg.x - e.pivot.x, y: n.sy + rg.y - e.pivot.y, accent: accents?.get?.(o.project) ?? o.accent ?? DEFAULT_PALETTE[0], phase: hash(String(o.id)) % flagArt.frames });
  }
  return out;
}

const sprites = new Map();
function makeImg(w, h, data) {
  try {
    let c = null;
    if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(w, h);
    else if (typeof document !== 'undefined') { c = document.createElement('canvas'); c.width = w; c.height = h; }
    const x = c?.getContext?.('2d'); if (!x) return null;
    const id = x.createImageData(w, h); id.data.set(data); x.putImageData(id, 0, 0);
    return c;
  } catch { return null; }
}
/** Cached sprite of the flag: { img|null, w, h, ox, oy, data }; ox, oy is the staff foot inside the image. */
export function flagSprite(accent, frame = 0) {
  const f = ((frame % flagArt.frames) + flagArt.frames) % flagArt.frames, k = `${accent}|${f}`;
  let s = sprites.get(k);
  if (!s) { const px = flagArt.pixels(accent, f); s = { ...px, img: makeImg(px.w, px.h, px.data) }; sprites.set(k, s); if (sprites.size > 256) sprites.delete(sprites.keys().next().value); }
  return s;
}

/** Draw the flags in the view; they wave at ~6 fps from t (seconds), each with its own phase. */
export function drawFlags(g, flags, t, gview) {
  const r = gview?.rect;
  for (const fl of flags) {
    if (r && (fl.x < r[0] - 20 || fl.x > r[2] + 20 || fl.y < r[1] - 20 || fl.y > r[3] + 30)) continue;
    const s = flagSprite(fl.accent, Math.floor(t * 6) + fl.phase);
    if (s.img) g.image(s.img, 0, 0, s.w, s.h, Math.round(fl.x - s.ox), Math.round(fl.y - s.oy), s.w, s.h);
    else g.rect(Math.round(fl.x), Math.round(fl.y - 14), 6, 5, fl.accent);   // no canvas (headless): a plain pennant block
  }
}
