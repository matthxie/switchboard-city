// Pixel kit for this world's art: a small RGBA buffer with a second, emissive buffer. Every art module draws with it.
// Coordinates are view px relative to the sprite's pivot (a building: the footprint's north corner; a prop: the foot
// point). Pure and deterministic: no clock, no randomness (use hash01 for "random" detail).
//
//   const c = canvasOf(x0, y0, x1, y1)   the extent, as the module's extent() returns it
//   c.set(x, y, rgb, a)                  base pixel
//   c.glow(x, y, rgb, a)                 base pixel AND emissive pixel (it keeps its colour at night, over the veil)
//   c.rect / c.grect                     filled rects (base / base + emissive)
//   c.outline(tint)                      1 px outline round everything drawn so far, tinted by the neighbour
//   c.flush(g, fx, fy, eg)               write the base to g and the emissive buffer to eg (eg may be null)
//   c.rgba() / c.glowRgba()              the raw buffers (previews and tests)

export const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const SHADE = hex('#120a24'), WARM = hex('#f0f4ff');
export const dk = (c, k) => mix(c, SHADE, k);
export const lt = (c, k) => mix(c, WARM, k);
/** 5-tone ramp: deep shadow, shadow, base, light, highlight. */
export const ramp = c => { c = typeof c === 'string' ? hex(c) : c; return [dk(c, 0.5), dk(c, 0.25), c, lt(c, 0.2), lt(c, 0.42)]; };
export const HEX = /^#[0-9a-fA-F]{6}$/;

/** A stable number in [0, 1) from integers (detail placement without randomness). */
export function hash01(...n) {
  let h = 0x811c9dc5;
  for (const v of n) { h ^= v | 0; h = Math.imul(h, 0x01000193); h ^= h >>> 13; }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function canvasOf(x0, y0, x1, y1) {
  x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
  const w = x1 - x0, h = y1 - y0, d = new Uint8ClampedArray(w * h * 4);
  let e = null;   // emissive buffer, made on first use
  const put = (buf, x, y, c, a) => {
    x = Math.round(x) - x0; y = Math.round(y) - y0;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    if (a >= 255 || !buf[i + 3]) { buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = a; return; }
    const k = a / 255;   // over an existing pixel: blend, keep the stronger alpha
    buf[i] += (c[0] - buf[i]) * k; buf[i + 1] += (c[1] - buf[i + 1]) * k; buf[i + 2] += (c[2] - buf[i + 2]) * k;
    buf[i + 3] = Math.max(buf[i + 3], a);
  };
  const c = {
    x0, y0, w, h,
    set(x, y, col, a = 255) { put(d, x, y, col, a); },
    /** A pixel that glows: drawn in the base and in the emissive buffer. */
    glow(x, y, col, a = 255) { put(d, x, y, col, a); put(e ??= new Uint8ClampedArray(w * h * 4), x, y, col, a); },
    /** Clear a pixel in both buffers (cut-outs). */
    clear(x, y) { x = Math.round(x) - x0; y = Math.round(y) - y0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; d[i + 3] = 0; if (e) e[i + 3] = 0; },
    get(x, y) { x = Math.round(x) - x0; y = Math.round(y) - y0; return x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0; },
    rect(x, y, rw, rh, col, a = 255) { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) put(d, x + i, y + j, col, a); },
    grect(x, y, rw, rh, col, a = 255) { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) c.glow(x + i, y + j, col, a); },
    /** 1 px outline (tinted by the neighbour it touches, never flat black) round every opaque pixel. */
    outline(tint = 0.65) {
      const src = d.slice(), out = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (src[(y * w + x) * 4 + 3]) continue;
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + ax, ny = y + ay;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = (ny * w + nx) * 4;
          if (src[j + 3] === 255) { out.push([x, y, dk([src[j], src[j + 1], src[j + 2]], tint)]); break; }
        }
      }
      for (const [x, y, col] of out) put(d, x + x0, y + y0, col, 255);
    },
    flush(g, fx, fy, eg = null) {
      write(g, d, fx, fy);
      if (eg && e) write(eg, e, fx, fy);
    },
    rgba() { return d; },
    glowRgba() { return e; },
  };
  function write(g, buf, fx, fy) {
    if (typeof g.createImageData === 'function' && typeof g.putImageData === 'function') {
      // putImageData replaces pixels: composite over what the context holds already (a module may flush twice)
      const prev = typeof g.getImageData === 'function' ? g.getImageData(fx + x0, fy + y0, w, h) : null;
      const img = g.createImageData(w, h);
      for (let i = 0; i < buf.length; i += 4) {
        const a = buf[i + 3];
        if (prev && a < 255) {
          const pa = prev.data[i + 3] / 255, k = a / 255, oa = k + pa * (1 - k);
          for (let ch = 0; ch < 3; ch++) img.data[i + ch] = oa ? Math.round((buf[i + ch] * k + prev.data[i + ch] * pa * (1 - k)) / oa) : 0;
          img.data[i + 3] = Math.round(oa * 255);
        } else { img.data[i] = Math.round(buf[i]); img.data[i + 1] = Math.round(buf[i + 1]); img.data[i + 2] = Math.round(buf[i + 2]); img.data[i + 3] = a; }
      }
      g.putImageData(img, fx + x0, fy + y0);
      return;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!buf[i + 3]) continue;
      g.globalAlpha = buf[i + 3] / 255;
      g.fillStyle = `rgb(${Math.round(buf[i])},${Math.round(buf[i + 1])},${Math.round(buf[i + 2])})`;
      g.fillRect(fx + x0 + x, fy + y0 + y, 1, 1);
    }
    g.globalAlpha = 1;
  }
  return c;
}

// ---- iso helpers (32x16 tile: screen x = (tx - ty) * 16, y = (tx + ty) * 8, z goes up the screen) ----
/** Screen px of a footprint point (tiles from the pivot) at height z px. */
export const iso = (tx, ty, z = 0) => [(tx - ty) * 16, (tx + ty) * 8 - z];
