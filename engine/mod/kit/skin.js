// Skins (docs/skins.md): a world's look as plain data, separate from its layout. Pure, no DOM, no clock.
// A world declares `skin` (an object). Along `extends` the skins merge: objects key by key, arrays and values replace
// (the child wins). A child skin may also say `tint: { toward: '#rrggbb', amount: 0..1 }`: every '#rrggbb' colour it
// inherits is mixed that far toward `toward` first, then the child's own values are laid over (never tinted).
// The engine reads four skin keys itself (terrain, classes, sea, light); every other key belongs to the world.

const HEX = /^#[0-9a-f]{6}$/i;
const isPlain = v => v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** Mix colour `c` toward `to` by k (0..1). Both '#rrggbb'; integer rounding, so the result is the same on every platform. */
export function mixHex(c, to, k) {
  const a = parseInt(c.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = s => { const x = (a >> s) & 255, y = (b >> s) & 255; return Math.round(x + (y - x) * k); };
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

/** A deep copy of plain data with every '#rrggbb' string mixed toward `to` by k. */
export function tintData(v, to, k) {
  if (typeof v === 'string') return HEX.test(v) ? mixHex(v, to, k) : v;
  if (Array.isArray(v)) return v.map(x => tintData(x, to, k));
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, tintData(x, to, k)]));
  return v;
}

const merge = (p, c) => {
  if (c === undefined) return p;
  if (!isPlain(p) || !isPlain(c)) return c;
  const out = { ...p };
  for (const [k, v] of Object.entries(c)) out[k] = merge(p[k], v);
  return out;
};

/** A tint the engine can use, or null. */
const tintOf = t => (isPlain(t) && typeof t.toward === 'string' && HEX.test(t.toward) && Number.isFinite(t.amount) && t.amount >= 0 && t.amount <= 1 ? t : null);

/** The tint a world's own skin applies to what it inherits ({ toward, amount }), or null. */
export const tintOfSkin = s => (isPlain(s) ? tintOf(s.tint) : null);

/** The skin of a child laid over its parent's resolved skin (null when neither has one). `tint` is applied, not kept. */
export function applySkin(parent, child) {
  if (!isPlain(child)) return parent ?? null;
  if (!parent && !('tint' in child)) return child;
  const { tint, ...own } = child, t = tintOf(tint);
  const base = parent && t ? tintData(parent, t.toward, t.amount) : parent;
  return base ? merge(base, own) : own;
}

/** Problems in a world's own `skin` against the skin it inherits: plain { kind: 'skin', mod, reason } records that say
 *  what to fix. A problem never stops the world: the bad value is used or ignored as the reason says. */
export function lintSkin(skin, parent, modId) {
  const out = [], add = reason => out.push({ kind: 'skin', mod: modId, reason });
  if (skin === undefined || skin === null) return out;
  if (!isPlain(skin)) { add('skin must be a plain object of look data (see docs/skins.md); ignored'); return out; }
  if (skin.tint !== undefined && !tintOf(skin.tint))
    add("skin.tint must be { toward: '#rrggbb', amount: a number from 0 to 1 }; ignored");
  const walk = (v, p, path) => {
    if (typeof v === 'function') { add(`skin.${path} is a function; a skin is plain data only (strings, numbers, arrays, objects)`); return; }
    if (p === undefined) return;
    if (typeof p === 'string' && HEX.test(p) && !(typeof v === 'string' && HEX.test(v)))
      add(`skin.${path} must be a '#rrggbb' colour like the parent's ${JSON.stringify(p)}, got ${JSON.stringify(v)?.slice(0, 40)}`);
    else if (Array.isArray(p) && !Array.isArray(v)) add(`skin.${path} must be a list like the parent's (an array of ${p.length}), got ${typeof v}`);
    else if (Array.isArray(p) && Array.isArray(v) && v.length !== p.length)
      add(`skin.${path} has ${v.length} entries, the parent's has ${p.length}: the style code picks by hash % length, so other entries get picked (a look change only). Keep ${p.length} to change colours only`);
    else if (isPlain(p) && !isPlain(v)) add(`skin.${path} must be an object like the parent's, got ${Array.isArray(v) ? 'an array' : typeof v}`);
    if (isPlain(v) && isPlain(p)) for (const [k, x] of Object.entries(v)) {
      if (!(k in p)) add(`skin.${path}.${k} is not in the parent's skin: nothing reads it (a typo? keys: ${Object.keys(p).slice(0, 12).join(', ')})`);
      else walk(x, p[k], `${path}.${k}`);
    }
  };
  for (const [k, v] of Object.entries(skin)) {
    if (k === 'tint') continue;
    if (typeof v === 'function') { walk(v, undefined, k); continue; }
    if (parent && isPlain(parent) && !(k in parent)) add(`skin.${k} is not in the parent's skin: nothing reads it (a typo? keys: ${Object.keys(parent).join(', ')})`);
    else walk(v, parent?.[k], k);
  }
  return out;
}
