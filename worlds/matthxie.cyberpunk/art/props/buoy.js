// A channel buoy on the water: a can (red, p.v & 1) or a cone (green) on a float with a small light, or (p.v & 2) a channel
// light on the leading line. Lit at night, with its reflection on the water. Pivot: the tile's NORTH corner; the buoy floats at the tile's middle.
import { canvasOf } from '../px.js';
import { box, shadow, view, boxExt } from './_kit.js';

export const name = 'buoy';
export const frames = 1;
export const emissive = true;
const RED = [235, 52, 64], GREEN = [52, 200, 110];
export function extent(p, style) { return boxExt(2, 2, 14, 14, -6, 16, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const red = ((p && p.v) | 0) & 1, col = red ? RED : GREEN, c = canvasOf(...extent(p, style));
  if (((p && p.v) | 0) & 2) {
    // a channel light on the leading line: a low float with a white lamp, its streak on the water at night
    box(c, 8, 8, 1.2, 1.2, 0, 2, { top: [150, 156, 176], l: [110, 114, 132], r: [80, 84, 100] });
    const [x, y] = view(8, 8, 3);
    (lit ? c.glow : c.set).call(c, x, y, [236, 240, 255]);
    if (lit) for (let k = 1; k < 5; k++) c.glow(x, y + 3 + k, [180, 220, 255], 60 - k * 12);
    c.flush(g, fx, fy, eg);
    return;
  }
  const dk = k => col.map(v => v * k);
  shadow(c, ...view(8, 8), 4, 2, 40);
  box(c, 8, 8, 2.4, 2.4, 0, 3, { top: dk(0.9), l: dk(0.8), r: dk(0.55) });
  if (red) box(c, 8, 8, 1.4, 1.4, 3, 9, { top: dk(1), l: dk(0.85), r: dk(0.6) });
  else for (let z = 3; z < 10; z++) { const r = 1.6 * (1 - (z - 3) / 8); box(c, 8, 8, r, r, z, z + 1, { top: dk(1), l: dk(0.85), r: dk(0.6) }); }
  c.outline();
  const [x, y] = view(8, 8, 11), light = red ? [255, 70, 80] : [80, 255, 140];
  (lit ? c.glow : c.set).call(c, x, y, light);
  if (lit) { c.glow(x, y - 1, light, 120); c.glow(x - 1, y, light, 80); c.glow(x + 1, y, light, 80); for (let k = 2; k < 6; k++) c.glow(x, y + 11 + k, light, 70 - k * 10); }
  c.flush(g, fx, fy, eg);
}
