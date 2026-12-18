// Render memory budgets: how much the renderer's caches may hold, and what it builds ahead of need.
//
//   memoryBudget(opt) -> { spriteMB, groundMB, tileMB, atlasPages, prefetch, tileStore, ground }
//     opt: undefined (the defaults), 'low', or an object of the fields below (unset fields: the defaults; 'low' with
//     overrides: { preset: 'low', ...fields })
//
//   spriteMB       sprite cache cap (sprites.js; an entry drawn in the last 2 s is never evicted)        default 48, low 16
//   groundMB       baked ground chunks, per class (1x chunks and Map LOD bitmaps; ground-cache.js)      default 32, low 8
//   tileMB         Map zoom tile pages (map-tiles.js; at least one 1024 px page, 4 MB)                 default 48, low 8
//   atlasPages     Map zoom actor atlas pages, one per device scale (actor-atlas.js; 4 MB each)       default 3, low 2
//   prefetch       idle prefetch: the next zoom step out and the pan margin, the Map zoom ring        default true, low false
//   tileStore      baked Map tiles kept in IndexedDB across sessions (map-tile-store.js)              default true, low false
//
// Pinned entries (what the current frame shows) survive every cap, so a cap is soft by at most one view.
// `ground` is the createGroundCache options for groundMB, or undefined for the default cache (exactly the old one).

export const MEMORY_DEFAULT = Object.freeze({ spriteMB: 48, groundMB: 32, tileMB: 48, atlasPages: 3, prefetch: true, tileStore: true });
export const MEMORY_LOW = Object.freeze({ spriteMB: 16, groundMB: 8, tileMB: 8, atlasPages: 2, prefetch: false, tileStore: false });

const CHUNK_BYTES = 512 * 256 * 4;   // one 1x ground chunk (ground.js CHUNK_W x CHUNK_H)
const pos = (v, d) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d);

export function memoryBudget(opt) {
  const o = opt === 'low' ? { preset: 'low' } : opt && typeof opt === 'object' ? opt : {};
  const base = o.preset === 'low' ? MEMORY_LOW : MEMORY_DEFAULT;
  const m = {
    spriteMB: pos(o.spriteMB, base.spriteMB),
    groundMB: pos(o.groundMB, base.groundMB),
    tileMB: pos(o.tileMB, base.tileMB),
    atlasPages: Math.max(1, Math.round(pos(o.atlasPages, base.atlasPages))),
    prefetch: typeof o.prefetch === 'boolean' ? o.prefetch : base.prefetch,
    tileStore: typeof o.tileStore === 'boolean' ? o.tileStore : base.tileStore,
  };
  const maxBytes = Math.round(m.groundMB * 1048576);
  m.ground = m.groundMB === MEMORY_DEFAULT.groundMB ? undefined : { maxChunks: Math.max(4, Math.floor(maxBytes / CHUNK_BYTES)), maxBytes };
  return m;
}
