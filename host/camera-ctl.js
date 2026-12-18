// Engine camera controller (M4 P1). Pure and DOM-free: vp, store, now and reduceMotion are injected so node tests run it.
// Camera = { x, y, z } (float tiles at the view centre, zoom). Maths come from camera.js; this adds state, tween, clamp, persistence.
import { ZOOMS, MAP_ZOOMS, FINE_ZOOMS, tileRectScreen, fitCamera, stepZoom, zoomAt, clampCamera, clampZoom, nearestZoom, cssToWorld } from '../render/index.js';

const TWEEN_MS = 300;       // parity: camera.tween-300ms
const FLY_MS = [350, 900];  // flyTo: the pan's least and most time (ladder mode)
const DRAG_PX = 4;          // parity: camera.drag-pan-threshold (the threshold itself is applied by input-ctl; exported for it)
const WHEEL_STEP = 80;
const CLAMP_PAD = 10;       // parity: camera.clamp-land
// Ladder mode (a `zooms` ladder): a wheel or pinch scales the zoom continuously, and SETTLE_MS after its last event the
// zoom snaps to the nearest level. Snapping, not a free settled value: the levels are the crisp device scales, the Map
// tiles are baked per device scale (a free value would bake and keep a tile set per gesture), and a saved z stays a level.
const SETTLE_MS = 200;
const WHEEL_K = 0.002;      // zoom factor per wheel delta px: exp(-deltaY * k); a mouse notch (~100) is about one level
const PINCH_K = 0.01;       // a pinch (wheel + ctrlKey in WebKit and Chromium) sends small deltas
export { DRAG_PX };

/** createVillage's `zooms` option -> a ladder (ascending, positive) or null (the classic ZOOMS steps). */
export function zoomLadder(opt) {
  if (opt === 'fine') return FINE_ZOOMS;
  if (!Array.isArray(opt)) return null;
  const l = [...new Set(opt.filter(z => typeof z === 'number' && z > 0 && Number.isFinite(z)))].sort((a, b) => a - b);
  return l.length >= 2 ? l : null;
}

/** parity: loop.visibility-rules. The village draws unless hidden, zero-width, or under a full panel (peek and village-only count as visible). */
export function isActive({ hidden = false, panel = '', peek = false, villageOnly = false, width = 1 } = {}) {
  return !hidden && (panel !== 'full' || !!peek || !!villageOnly) && width > 0;
}

/**
 * zooms: a ladder (zoomLadder()) turns on ladder mode: steps go through it, wheel and pinch zoom continuously round the
 * pointer and settle on a level, and every zoom pans freely (no Map fit lock). Without it the classic steps hold.
 * timers: { setTimeout, clearTimeout } for the settle (ladder mode only); onSettle(): called after a gesture settled.
 */
export function createCameraCtl({ vp, store, key, reduceMotion = false, now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()), zooms = null, timers = globalThis, onSettle } = {}) {
  const ladder = zoomLadder(zooms);
  const view = () => (typeof vp === 'function' ? vp() : vp) || { w: 0, h: 0 };
  const reduce = () => (typeof reduceMotion === 'function' ? !!reduceMotion() : !!reduceMotion);
  let cam = { x: 0, y: 0, z: 2 }, focus = null, bounds = null;
  let userMoved = false, tween = null, homeLater = false, wheelAcc = 0;
  let gesture = null;   // ladder mode, while a wheel or pinch zoom is in flight: { anchor, timer }

  // parity: camera.persisted
  const remember = () => { userMoved = true; persist(); };
  const persist = () => { try { store?.set?.(key, { v: 2, ...ctl.get() }); } catch { /* storage may be unavailable */ } };

  // parity: camera.clamp-land (land + 10 tiles); on Map the camera is a fit level, centred on the town
  function clamp(c) {
    let o = bounds ? clampCamera(c, bounds, CLAMP_PAD) : c;
    if (!ladder && o.z < 1 && focus) { const f = fitCamera(focus, view()); o = { ...o, x: f.x, y: f.y }; }
    return o;
  }
  // Map level that shows the whole town: the largest of 1/2, 1/4, 1/8 that fits.
  function mapLevel() {
    if (!focus) return MAP_ZOOMS[0];
    const vpt = view(), [x0, y0, x1, y1] = tileRectScreen(focus), w = x1 - x0 + 48, h = y1 - y0 + 48;
    return MAP_ZOOMS.find(k => w * k <= vpt.w && h * k <= vpt.h) ?? MAP_ZOOMS.at(-1);
  }
  function panTo(x, y, animate) {
    const t = clamp({ ...cam, x, y });
    if (!animate || reduce()) { cam = t; tween = null; }   // parity: camera.reduced-motion-instant
    else tween = { t0: now(), x0: cam.x, y0: cam.y, x1: t.x, y1: t.y };
  }

  const ctl = {
    get cam() { return cam; },
    get userMoved() { return userMoved; },
    set userMoved(v) { userMoved = !!v; },
    get tweening() { return !!tween; },
    /** focus: tile rect the home fit shows; bounds: land tile rect the camera clamps to (+10). */
    setRects(f, b) { focus = f || null; bounds = b || null; cam = clamp(cam); },
    // parity: camera.home-fit, camera.map-fit
    home({ animate = true } = {}) {
      if (!focus) return false;
      const v = view();
      if (!v.w) { homeLater = true; return false; }   // parity: camera.fit-waits-hidden
      homeLater = false;
      settleNow(false);
      const f = fitCamera(focus, v, { zooms: ladder ?? undefined });
      cam = { ...cam, z: f.z };
      panTo(f.x, f.y, animate);
      return true;
    },
    // parity: camera.auto-refit, camera.refit-after-peek: until the user moves, a resize refits; a deferred fit runs on first size.
    onResize() {
      if (view().w && (homeLater || !userMoved)) ctl.home({ animate: false });
      else cam = clamp(cam);
      return true;
    },
    // parity: camera.zoom-levels
    setZoom(z, anchor) {
      if (ladder) {
        if (!ladder.includes(z)) return false;
        settleNow(false);
        if (z === cam.z) return false;
        tween = null;
        cam = clamp(zoomAt(cam, view(), z, anchor));
        remember();
        return true;
      }
      if (!ZOOMS.includes(z)) return false;
      if (z < 1) { if (cam.z < 1) return false; z = mapLevel(); }
      if (z === cam.z) return false;
      tween = null;
      cam = clamp(zoomAt(cam, view(), z, anchor));
      remember();
      return true;
    },
    // parity: camera.zoom-buttons
    zoomStep(dir, anchor) { return ctl.setZoom(stepZoom(cam.z, dir, ladder ?? undefined), anchor); },
    // parity: camera.wheel-anchor: 80-delta accumulator, one step per crossing, anchored at the pointer
    // Ladder mode: a continuous zoom round the pointer (e: the wheel event's ctrlKey, set by a trackpad pinch, and deltaMode)
    wheel(deltaY, anchor, e) {
      if (ladder) {
        const d = deltaY * (e?.deltaMode === 1 ? 16 : e?.deltaMode === 2 ? 400 : 1);
        return ctl.pinch(Math.exp(-d * (e?.ctrlKey ? PINCH_K : WHEEL_K)), anchor);
      }
      wheelAcc += deltaY;
      if (Math.abs(wheelAcc) <= WHEEL_STEP) return false;
      const dir = wheelAcc < 0 ? 1 : -1;
      wheelAcc = 0;
      return ctl.zoomStep(dir, anchor);
    },
    /** Ladder mode: scale the zoom by `factor` round CSS `anchor` (a gesture frame); it settles SETTLE_MS after the last call. */
    pinch(factor, anchor) {
      if (!ladder || !(factor > 0) || !Number.isFinite(factor)) return false;
      const z = clampZoom(cam.z * factor, ladder);
      tween = null;
      if (gesture) timers.clearTimeout(gesture.timer);
      gesture = { anchor: anchor ?? gesture?.anchor ?? null, timer: timers.setTimeout(() => settleNow(true), SETTLE_MS) };
      if (z !== cam.z) cam = clamp(zoomAt(cam, view(), z, anchor));
      userMoved = true;
      return true;
    },
    /** True while a wheel or pinch zoom is in flight (ladder mode): frames scale the last drawn frame until it settles. */
    get gesturing() { return !!gesture; },
    /** The zoom ladder (ladder mode) or null. */
    get zooms() { return ladder; },
    /** Settle a gesture in flight now (the debounce does it otherwise). */
    settle() { return settleNow(true); },
    /** Drag pan: the world follows the pointer by (dx, dy) CSS px. Persisted by endDrag(). */
    panBy(dx, dy) {
      tween = null;
      const v = view(), a = cssToWorld(cam, v, v.w / 2, v.h / 2), b = cssToWorld(cam, v, v.w / 2 - dx, v.h / 2 - dy);
      cam = clamp({ ...cam, x: cam.x + (b.tx - a.tx), y: cam.y + (b.ty - a.ty) });
      userMoved = true;
    },
    endDrag() { cam = clamp(cam); remember(); },
    // parity: camera.center-on-selected, camera.tween-300ms
    centerOn({ x, y }, { animate = true, zoomIn = false } = {}) {
      if (zoomIn && cam.z < 1) cam = { ...cam, z: 2 };
      panTo(x, y, animate);
    },
    /**
     * Ladder mode: fly to tile rect `r` (an island) and end at the level that fits it. A target off the view is reached
     * at a level that shows both ends (the pan crosses baked Map tiles, not close-up ground), then the zoom lands on the
     * fit. The pan takes FLY_MS[0] to FLY_MS[1] by distance; reduced motion jumps. False without a ladder.
     */
    flyTo(r) {
      if (!ladder || !r) return false;
      settleNow(false);
      const v = view(), f = fitCamera(r, v, { zooms: ladder });
      const both = { ox: Math.min(r.ox, Math.floor(cam.x)), oy: Math.min(r.oy, Math.floor(cam.y)), w: 0, h: 0 };
      both.w = Math.max(r.ox + r.w, Math.ceil(cam.x) + 1) - both.ox; both.h = Math.max(r.oy + r.h, Math.ceil(cam.y) + 1) - both.oy;
      const over = Math.min(cam.z, fitCamera(both, v, { zooms: ladder }).z);
      if (reduce()) { tween = null; cam = clamp({ x: f.x, y: f.y, z: f.z }); remember(); return true; }
      if (over < cam.z) cam = clamp(zoomAt(cam, v, over, null));
      const dpx = Math.hypot(f.x - cam.x, f.y - cam.y) * 16 * cam.z;   // about the CSS px the pan crosses
      const ms = Math.min(FLY_MS[1], Math.max(FLY_MS[0], FLY_MS[0] + dpx * 0.4));
      tween = { t0: now(), x0: cam.x, y0: cam.y, x1: f.x, y1: f.y, z1: f.z, ms };
      remember();
      return true;
    },
    /** Advance the tween to nowMs; true while it still needs frames. */
    tick(nowMs) {
      if (!tween) return false;
      const p = Math.min(1, (nowMs - tween.t0) / (tween.ms ?? TWEEN_MS)), e = 1 - (1 - p) ** 3;
      cam = clamp({ ...cam, x: tween.x0 + (tween.x1 - tween.x0) * e, y: tween.y0 + (tween.y1 - tween.y0) * e });
      if (p >= 1) {
        if (tween.z1 != null && tween.z1 !== cam.z) cam = clamp({ x: tween.x1, y: tween.y1, z: tween.z1 });
        tween = null;
      }
      return !!tween;
    },
    // parity: camera.terminal-save-restore: get() counts a tween in flight as done
    get() { return { v: 2, x: tween ? tween.x1 : cam.x, y: tween ? tween.y1 : cam.y, z: tween?.z1 ?? (gesture ? nearestZoom(cam.z, ladder) : cam.z) }; },
    /** Accepts { v: 2, x, y, z }; a classic camera (world px) only restores the zoom level. */
    set(c) {
      if (!c) return;
      if (ladder) {
        // any saved zoom (an old level, or a value off the ladder) loads as its nearest level
        const z = Number.isFinite(+c.z) && +c.z > 0 ? nearestZoom(clampZoom(+c.z, ladder), ladder) : null;
        const xy = c.v === 2 && Number.isFinite(+c.x) && Number.isFinite(+c.y);
        if (!xy && z == null) return;
        settleNow(false);
        cam = { x: xy ? +c.x : cam.x, y: xy ? +c.y : cam.y, z: z ?? cam.z };
        tween = null; cam = clamp(cam); userMoved = true;
        return;
      }
      if (c.v === 2 && Number.isFinite(+c.x) && Number.isFinite(+c.y)) cam = { x: +c.x, y: +c.y, z: ZOOMS.includes(c.z) ? c.z : cam.z };
      else if (ZOOMS.includes(c.z)) cam = { ...cam, z: c.z };
      else return;
      tween = null; cam = clamp(cam); userMoved = true;
    },
    // parity: camera.reset-button
    reset() { userMoved = false; ctl.home({ animate: true }); persist(); },
    // parity: camera.keys: + = - 0
    key(k) {
      if (k === '+' || k === '=') { ctl.zoomStep(1); return true; }
      if (k === '-') { ctl.zoomStep(-1); return true; }
      if (k === '0') { ctl.reset(); return true; }
      return false;
    },
    /** CSS px in the viewport -> tile point on the ground plane. */
    cssToTile(x, y) { const w = cssToWorld(cam, view(), x, y); return { x: w.tx, y: w.ty }; },
    /** Stop the settle timer (destroy). */
    stop() { if (gesture) timers.clearTimeout(gesture.timer); gesture = null; },
  };
  // A gesture in flight ends: the zoom goes to the nearest level round the gesture's anchor. notify: persist and tell the
  // host (the debounce); a step, a fit or a set() that ends it makes its own move and save.
  function settleNow(notify) {
    if (!gesture) return false;
    const g = gesture;
    gesture = null;
    timers.clearTimeout(g.timer);
    const z = nearestZoom(cam.z, ladder);
    if (z !== cam.z) cam = clamp(zoomAt(cam, view(), z, g.anchor));
    if (notify) { remember(); onSettle?.(); }
    return true;
  }
  return ctl;
}
