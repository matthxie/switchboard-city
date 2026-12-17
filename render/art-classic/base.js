// The classic projection constants and hash the classic art builders read. Copied verbatim from Agentville's
// web/src/world.js so the art renders pixel-identically; that file stays the classic renderer's own copy.
export const T = 16;
export const ACCENT = ['#e4572e', '#2e86de', '#f2b134', '#9b59b6', '#16a085', '#e84393', '#27ae60', '#d35400'];
export const ISO = 0.8;
export const isoP = (x, y) => [(x - y) * ISO, (x + y) * ISO / 2];
export const isoInv = (X, Y) => { const a = X / ISO, b = 2 * Y / ISO; return [(a + b) / 2, (b - a) / 2]; };
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
