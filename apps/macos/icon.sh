#!/bin/sh
# Builds Resources/AppIcon.icns, StatusTemplate.png and StatusTemplate@2x.png.
#   ./icon.sh
# AppIcon: a 1-engineer fake roster (fake names only) goes through adapters/switchboard, the headless render tool draws
# the island from the package's own sprites, then a node helper crops it, rounds the corners and pads it to the macOS
# icon shape. sips and iconutil make the .icns. StatusTemplate*: a black-with-alpha island and house, drawn by the helper.
# Needs node (22.13+), the repo's dev deps (npm ci: playwright-core, pngjs), sips and iconutil.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
RES="$HERE/Resources"
TMP=$(mktemp -d "${TMPDIR:-/tmp}/sbc-icon.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM
mkdir -p "$RES"

cat > "$TMP/snap.mjs" <<JS
import sw from '$ROOT/adapters/switchboard/index.js';
const now = 1794500000000, hb = m => new Date(now - m * 60000).toISOString();
const s = (h, st, m) => ({ engineerHandle: 'eng-north', handle: h, repo: 'demo/app', branch: 'main', status: st,
  summary: 'fake', lastHeartbeat: hb(m), runtime: 'claude', model: 'model-a' });
const view = sw.toSnapshot({ sessions: [s('a', 'working', 1), s('b', 'working', 2), s('c', 'idle', 20), s('d', 'needs_human', 3)] }, { now });
console.log(JSON.stringify(view));
JS
node "$TMP/snap.mjs" > "$TMP/snap.json"
(cd "$ROOT" && npm run --silent render -- "$TMP/snap.json" "$TMP/render.png" --zoom 1 --size 1024x1024 >/dev/null)

cat > "$TMP/shape.mjs" <<JS
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { PNG } = createRequire('$ROOT/package.json')('pngjs');
const [src, master, t18, t36] = process.argv.slice(2);

// 1. App icon master, 1024x1024: crop 640x640 of the render, scale into an 824 squircle-ish rounded square, 100 px margin.
const r = PNG.sync.read(fs.readFileSync(src));
const CX = 480, CY = 470, CROP = 640, BOX = 824, OFF = 100, RAD = BOX * 0.2237;
const out = new PNG({ width: 1024, height: 1024 });
const px = (x, y, c) => r.data[(Math.min(r.height - 1, Math.max(0, y)) * r.width + Math.min(r.width - 1, Math.max(0, x))) * 4 + c];
for (let y = 0; y < BOX; y++) for (let x = 0; x < BOX; x++) {
  // rounded-rect coverage, 4x4 supersampled
  let cov = 0;
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const fx = x + (sx + 0.5) / 4, fy = y + (sy + 0.5) / 4;
    const dx = Math.max(RAD - fx, fx - (BOX - RAD), 0), dy = Math.max(RAD - fy, fy - (BOX - RAD), 0);
    if (dx * dx + dy * dy <= RAD * RAD) cov++;
  }
  if (!cov) continue;
  const u = CX - CROP / 2 + (x + 0.5) * CROP / BOX, v = CY - CROP / 2 + (y + 0.5) * CROP / BOX;
  const x0 = Math.floor(u - 0.5), y0 = Math.floor(v - 0.5), ax = u - 0.5 - x0, ay = v - 0.5 - y0;
  const o = ((y + OFF) * 1024 + x + OFF) * 4;
  for (let c = 0; c < 3; c++) out.data[o + c] = Math.round(
    px(x0, y0, c) * (1 - ax) * (1 - ay) + px(x0 + 1, y0, c) * ax * (1 - ay) + px(x0, y0 + 1, c) * (1 - ax) * ay + px(x0 + 1, y0 + 1, c) * ax * ay);
  out.data[o + 3] = Math.round(255 * cov / 16);
}
fs.writeFileSync(master, PNG.sync.write(out));

// 2. Menu-bar template: a house on an island diamond, black with alpha, in a 36x36 design grid.
const inPoly = (p, q, poly) => { let i = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
  const [xa, ya] = poly[a], [xb, yb] = poly[b];
  if ((ya > q) !== (yb > q) && p < (xb - xa) * (q - ya) / (yb - ya) + xa) i = !i; } return i; };
const SHAPES = [
  [[18, 22], [34, 28], [18, 34], [2, 28]],                          // island
  [[18, 3], [30, 13], [26, 13], [26, 25], [10, 25], [10, 13], [6, 13]], // house with roof
];
const HOLES = [[[15, 17], [21, 17], [21, 25], [15, 25]]];           // door
function tpl(size, file) {
  const t = new PNG({ width: size, height: size }), k = 36 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let cov = 0;
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
      const fx = (x + (sx + 0.5) / 4) * k, fy = (y + (sy + 0.5) / 4) * k;
      if (SHAPES.some(s => inPoly(fx, fy, s)) && !HOLES.some(h => inPoly(fx, fy, h))) cov++;
    }
    const o = (y * size + x) * 4; t.data[o + 3] = Math.round(255 * cov / 16);
  }
  fs.writeFileSync(file, PNG.sync.write(t));
}
tpl(18, t18); tpl(36, t36);
JS
node "$TMP/shape.mjs" "$TMP/render.png" "$TMP/master.png" "$RES/StatusTemplate.png" "$RES/StatusTemplate@2x.png"

SET="$TMP/AppIcon.iconset"
mkdir -p "$SET"
for s in 16 32 128 256 512; do
  d=$((s * 2))
  sips -z $s $s "$TMP/master.png" --out "$SET/icon_${s}x${s}.png" >/dev/null
  sips -z $d $d "$TMP/master.png" --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$RES/AppIcon.icns"
echo "icon.sh: wrote $(du -k "$RES/AppIcon.icns" | cut -f1) KB AppIcon.icns, StatusTemplate.png, StatusTemplate@2x.png in $RES"
