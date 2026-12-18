// A solid over any footprint (a curved beam, a car at any heading), drawn back to front like props/_kit.js prism().
//   solid(c, { box: [wx0, wy0, wx1, wy1], at(wx, wy) -> [a, b] | null, outer?(wx, wy) -> bool, z0, z1, top, l, r, deco?, lean? })
//   at: the local coordinates of a footprint point (null outside); outer: the shape whose edge shows a side face (default:
//   at itself; a track piece passes the whole beam, so the joint to the next piece shows no face); deco as prism();
//   lean: [dx, dy] world px per z step (a car banking into a curve).
import { view } from '../props/_kit.js';

export function solid(c, { box, at, outer, z0, z1, top, l, r, deco, lean }) {
  const [x0, y0, x1, y1] = box.map(v => Math.round(v * 2) / 2), pts = [];
  for (let wy = y0; wy <= y1; wy += 0.5) for (let wx = x0; wx <= x1; wx += 0.5) { const q = at(wx, wy); if (q) pts.push([wx, wy, q[0], q[1]]); }
  pts.sort((p, q) => (p[0] + p[1]) - (q[0] + q[1]) || p[0] - q[0]);
  const isIn = outer || ((x, y) => !!at(x, y));
  for (const [wx, wy, a, b] of pts) {
    const xo = !isIn(wx + 0.5, wy), yo = !isIn(wx, wy + 0.5);
    for (let z = z0; z < z1; z++) {
      const isTop = z === z1 - 1;
      if (!isTop && !xo && !yo) continue;
      const face = isTop ? 'top' : yo ? 'l' : 'r';
      let col = isTop ? top : yo ? l : r;
      if (deco) col = deco(face, a, b, z, col, xo, yo) || col;
      const k = lean ? z - z0 : 0, [x, y] = view(wx + (lean ? lean[0] * k : 0), wy + (lean ? lean[1] * k : 0), z);
      if (col.col) (col.glow ? c.glow : c.set).call(c, x, y, col.col, col.a ?? 255); else c.set(x, y, col);
    }
  }
}

/** Distance from p to the polyline pts, and the arc position of the nearest point (0..1 of its length). */
export function nearest(pts, px, py) {
  let best = Infinity, at = 0, run = 0, total = 0;
  const lens = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
    const d = Math.hypot(ax + dx * t - px, ay + dy * t - py);
    if (d < best) { best = d; at = total ? (run + lens[i - 1] * t) / total : 0; }
    run += lens[i - 1];
  }
  return [best, at];
}
