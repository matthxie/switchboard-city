// Pure accent picking (no DOM, no art): per-village accent colours distinct from their neighbours. The world build reads
// distinctPicks; render/accent.js re-exports these for drawing.

// parity: style.plot-accent-edge
// parity: style.flags-on-ridges
// parity: style.banners-on-plazas
export const DEFAULT_PALETTE = ['#e4572e', '#2e86de', '#f2b134', '#9b59b6', '#16a085', '#e84393', '#27ae60', '#d35400'];

const keyOf = b => String(b.project ?? b.name ?? '');
const gapBetween = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h), 0);

/**
 * Greedy graph colouring of village blocks by adjacency. blocks: [{project|name, x, y, w, h}] (tiles); two blocks are
 * neighbours when the gap between them is <= `near` tiles. Visits blocks in project-key order, so the result depends only
 * on the set of blocks, never on the order they arrive in. A block takes the first palette colour (least used overall,
 * then palette order) none of its already-coloured neighbours wears; when the palette is exhausted around it, the colour
 * worn by the fewest neighbours.
 * @returns {Map<string, string>} project -> accent
 */
export function distinctAccents(blocks, palette = DEFAULT_PALETTE, near = 6) {
  const pal = palette && palette.length ? palette : DEFAULT_PALETTE;
  const list = [...blocks].filter(b => b && keyOf(b)).sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0));
  const out = new Map(), idx = new Map(), tally = pal.map(() => 0);
  for (const b of list) {
    const k = keyOf(b);
    if (idx.has(k)) continue;
    const worn = pal.map(() => 0);
    for (const o of list) {
      const j = idx.get(keyOf(o));
      if (j !== undefined && o !== b && gapBetween(b, o) <= near) worn[j]++;
    }
    let best = 0;
    for (let i = 1; i < pal.length; i++) if (worn[i] < worn[best] || (worn[i] === worn[best] && tally[i] < tally[best])) best = i;
    idx.set(k, best); tally[best]++; out.set(k, pal[best]);
  }
  return out;
}

/**
 * Neighbour rule for any per-block pick (roof colour, paving pattern, ...). Same greedy as distinctAccents, generalised: blocks
 * visit in project-key order; `options(project)` lists the candidate values for that block, its own preferred value first.
 * A block keeps the first option none of its already-decided neighbours wears; when every option is worn around it, the one
 * worn by the fewest neighbours (earlier option wins ties). Depends only on the set of blocks, never on arrival order.
 * @param {Array<{project?:string,name?:string,x:number,y:number,w:number,h:number}>} blocks
 * @param {(project:string)=>any[]} options
 * @returns {Map<string, any>} project -> picked value
 */
export function distinctPicks(blocks, options, near = 6) {
  const list = [...blocks].filter(b => b && keyOf(b)).sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : keyOf(a) > keyOf(b) ? 1 : 0));
  const out = new Map(), seen = new Set();
  for (const b of list) {
    const k = keyOf(b);
    if (seen.has(k)) continue;
    seen.add(k);
    const opts = options(k) || [];
    if (!opts.length) continue;
    const worn = opts.map(() => 0);
    for (const o of list) {
      const ok = keyOf(o);
      if (o === b || ok === k || !out.has(ok) || gapBetween(b, o) > near) continue;
      const i = opts.indexOf(out.get(ok));
      if (i >= 0) worn[i]++;
    }
    let best = 0;
    for (let i = 1; i < opts.length; i++) if (worn[i] < worn[best]) best = i;
    out.set(k, opts[best]);
  }
  return out;
}
