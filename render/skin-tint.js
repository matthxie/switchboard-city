// A project's skin on art that has colours of its own (docs/skins.md "A skin per project"). A skin's `tint` mixes every
// colour it inherits toward one colour (engine/mod/kit/skin.js). The style colours already come tinted; the art's own
// colours (trees, props, hulls, the fixed parts of a building) do not. So a sprite of a tinted skin is rastered from its
// style with the tints taken out again (untintStyle) and then mixed pixel by pixel (tintCanvas): every colour in it
// gets the same mix, and a colour the skin sets itself (untinted) comes back to its own value.
// Pure apart from the canvas it is given. Runs once per sprite build, never per frame.

const HEX = /^#[0-9a-f]{6}$/i;

/** A short tag for a list of tints ('' for none): joins the sprite key, so each look is its own cache entry. */
export const tintTag = tints => (tints?.length ? tints.map(t => `${t.toward.slice(1)}${Math.round(t.amount * 1000)}`).join('+') : '');

/** Channel c (0..255) after the tints, in order. */
const tintChannel = (c, tints, s) => { for (const t of tints) { const y = (parseInt(t.toward.slice(1), 16) >> s) & 255; c = c + (y - c) * t.amount; } return c; };
const untintChannel = (c, tints, s) => {
  for (let i = tints.length - 1; i >= 0; i--) {
    const t = tints[i], y = (parseInt(t.toward.slice(1), 16) >> s) & 255;
    c = t.amount >= 1 ? y : (c - y * t.amount) / (1 - t.amount);
  }
  return Math.max(0, Math.min(255, c));
};
const hexOf = (v, f) => '#' + [16, 8, 0].map(s => Math.round(f(parseInt(v.slice(1), 16) >> s & 255, s)).toString(16).padStart(2, '0')).join('');

/** '#rrggbb' after the tints. */
export const tintHex = (v, tints) => (tints?.length && HEX.test(v) ? hexOf(v, (c, s) => tintChannel(c, tints, s)) : v);

/** A copy of a style object with every '#rrggbb' string taken back through the tints (the inverse of the skin's mix).
 *  Other values are kept; the copy is a plain object. */
export function untintStyle(style, tints) {
  if (!tints?.length || !style || typeof style !== 'object') return style;
  const walk = v => {
    if (typeof v === 'string') return HEX.test(v) ? hexOf(v, (c, s) => untintChannel(c, tints, s)) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(style);
}

/** Mix every pixel of a canvas through the tints, in place (alpha kept). A 256-entry table per channel. False when the
 *  canvas cannot be read (no 2d context): it is then left as it is. */
export function tintCanvas(canvas, tints) {
  if (!tints?.length || !canvas?.getContext) return false;
  const g = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
  if (!g?.getImageData || !canvas.width || !canvas.height) return false;
  const lut = [16, 8, 0].map(s => Uint8ClampedArray.from({ length: 256 }, (_, c) => Math.round(tintChannel(c, tints, s))));
  const im = g.getImageData(0, 0, canvas.width, canvas.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = lut[0][d[i]]; d[i + 1] = lut[1][d[i + 1]]; d[i + 2] = lut[2][d[i + 2]]; }
  g.putImageData(im, 0, 0);
  return true;
}

/** An 'rgba(r,g,b,a)' or '#rrggbb' colour after the tints (for the few parts drawn per frame, worked out once). */
export function tintColour(v, tints) {
  if (!tints?.length || typeof v !== 'string') return v;
  if (HEX.test(v)) return tintHex(v, tints);
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(v);
  if (!m) return v;
  const [r, g, b] = [16, 8, 0].map((s, k) => Math.round(tintChannel(+m[k + 1], tints, s)));
  return m[4] !== undefined ? `rgba(${r},${g},${b},${m[4]})` : `rgb(${r},${g},${b})`;
}
