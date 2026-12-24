// Engine input controller (M4 P1): pointer, wheel, keyboard and menu behaviour mirrored from classic village.js.
// Pure of DOM globals except what `cv`/`host` expose (addEventListener, getBoundingClientRect, classList, setPointerCapture),
// all optional-chained so a tiny fake EventTarget drives it in node.
const LONG_PRESS_MS = 500;
const DRAG_PX = 4;          // a touch that moves less is a tap or a long press
const PINCH_STEP = 1.5;     // classic levels: one level each time the fingers are this much further apart, or closer

/** Classic neighbourhood hit: a tile inside a village block grown by `pad` tiles. Returns the village or null. */
export function villageAtTile(villages, tx, ty, pad = 1) {
  for (const v of villages || []) {
    const b = v.area ?? v.block;   // an island of its own (the separate layout) is hit anywhere in its area
    if (b && tx >= b.x - pad && tx < b.x + b.w + pad && ty >= b.y - pad && ty < b.y + b.h + pad) return v;
  }
  return null;
}

/** Bind #zoom-in / #zoom-out / #zoom-reset. parity: camera.zoom-buttons, camera.reset-button */
export function bindZoomButtons(doc, camera) {
  const off = [];
  const on = (id, fn) => { const el = doc?.getElementById?.(id); if (el) { el.addEventListener('click', fn); off.push(() => el.removeEventListener?.('click', fn)); } };
  on('zoom-in', () => camera.zoomStep(1));
  on('zoom-out', () => camera.zoomStep(-1));
  on('zoom-reset', () => camera.reset());
  return () => off.forEach(f => f());
}

export function attachInput({ cv, host, camera, getHits, pick, alphaAt, resolve, villageAt, order, screenAt, centerOf, selected, app, isDemoId = () => false, onChange, emit, openPanel, timers } = {}) {
  const setT = (f, ms) => (timers || globalThis).setTimeout(f, ms), clearT = i => (timers || globalThis).clearTimeout(i);
  const fire = emit || ((name, detail) => globalThis.window?.dispatchEvent?.(new CustomEvent(name, { detail })));
  const st = { hover: null, hoverVil: null, hoverPanel: null, cursor: null, cursorKind: '' };
  const api = { get hover() { return st.hover; }, get hoverVil() { return st.hoverVil; }, get hoverPanel() { return st.hoverPanel; }, get cursor() { return st.cursor; }, get cursorStyle() { return st.cursorKind; }, detach };
  let drag = null, press = null;
  const touches = new Map();   // the fingers on the canvas: pointerId -> { x, y }, in the order they came
  let two = null;              // a two-finger pinch: { ids, x, y, d, moved }, its middle and how far apart the fingers were last

  const changed = () => onChange?.({ hover: st.hover, hoverVil: st.hoverVil, hoverPanel: st.hoverPanel, cursor: st.cursor, cursorStyle: st.cursorKind });
  const css = e => { const r = cv.getBoundingClientRect?.() || { left: 0, top: 0 }; return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  /** What a CSS point means: { id, house? } | { village } | { panel } | null (panel: a host panel key, 'link:<href>' or any other key). */
  function what(e) {
    const p = css(e), hit = pick(getHits?.() || [], p.x, p.y, { alphaAt });
    let r = hit ? resolve(hit) : null;
    if (!r && camera.cam.z < 1) { const v = villageAt?.(p.x, p.y); if (v) r = { village: v }; }
    return r;
  }
  const centerFor = id => {
    const c = centerOf?.(id);
    if (c) return c;
    const s = screenAt?.(id);
    if (!s || s.el || !Number.isFinite(s.x)) return null;
    const r = cv.getBoundingClientRect?.() || { left: 0, top: 0 };
    return camera.cssToTile(s.x - r.left, s.y - r.top);
  };

  // parity: inp.hover-cursor-state
  function setCursorStyle(k) { st.cursorKind = k; host?.classList?.toggle?.('hovering', k === 'pointer'); host?.classList?.toggle?.('dragging', k === 'grabbing'); }
  /** Hold the first two fingers from where they are now. */
  function grip() {
    const ids = [...touches.keys()].slice(0, 2);
    two = { ids, ...between(ids), moved: false };
  }
  const between = ids => {
    const [a, b] = ids.map(id => touches.get(id));
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  // The view follows the fingers' middle and zooms round it: smoothly on a zoom ladder, by whole levels on the classic ones.
  function pinchMove() {
    const n = between(two.ids);
    if (!two.moved && Math.hypot(n.x - two.x, n.y - two.y) <= DRAG_PX && Math.abs(n.d - two.d) <= DRAG_PX) return;
    two.moved = true;
    const at = css({ clientX: n.x, clientY: n.y });
    camera.panBy(n.x - two.x, n.y - two.y);
    two.x = n.x; two.y = n.y;
    if (camera.zooms) { camera.pinch(n.d / two.d, at); two.d = n.d; }
    else {
      while (n.d >= two.d * PINCH_STEP) { two.d *= PINCH_STEP; camera.zoomStep(1, at); }
      while (n.d <= two.d / PINCH_STEP) { two.d /= PINCH_STEP; camera.zoomStep(-1, at); }
    }
    changed();
  }
  /** A finger went. The two that remain pinch on, a single one pans on, and none of them selects anything. */
  function letGo() {
    if (two.moved) camera.endDrag();
    two = null;
    if (touches.size > 1) grip();
    else for (const t of touches.values()) drag = { x: t.x, y: t.y, lx: t.x, ly: t.y, moved: false, afterPinch: true };
    changed();
  }
  const onMove = e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (two) { if (two.ids.includes(e.pointerId)) pinchMove(); return; }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > DRAG_PX) { drag.moved = true; clearT(press); setCursorStyle('grabbing'); }   // parity: camera.drag-pan-threshold
      if (drag.moved) { camera.panBy(e.clientX - drag.lx, e.clientY - drag.ly); drag.lx = e.clientX; drag.ly = e.clientY; changed(); }
      return;
    }
    const p = what(e), id = p?.id || null, vil = p?.village?.name || null, panel = p?.panel || null;
    const hover = p?.house ? null : id;
    setCursorStyle(id || p?.village || p?.panel ? 'pointer' : '');
    if (hover !== st.hover || vil !== st.hoverVil || panel !== st.hoverPanel) { st.hover = hover; st.hoverVil = vil; st.hoverPanel = panel; }
    changed();
  };
  const onDown = e => {
    if (e.button !== 0) return;
    if (e.pointerType === 'touch') {
      // the first finger of a touch: whatever is still noted here ended without the browser saying so
      if (e.isPrimary !== false) { touches.clear(); two = null; }
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        clearT(press);
        try { cv.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
        if (drag?.moved) camera.endDrag();
        drag = null; setCursorStyle('');
        if (!two) grip();
        return;
      }
    }
    drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
    try { cv.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
    clearT(press);
    // parity: inp.right-click-long-press-menu: a long press on an agent or house opens its menu
    if (e.pointerType && e.pointerType !== 'mouse') {
      const at = { clientX: e.clientX, clientY: e.clientY };
      press = setT(() => {
        if (!drag || drag.moved) return;
        const p = what(at);
        if (!p?.id || isDemoId(p.id)) return;
        drag = null; setCursorStyle('');
        app.menu(p.id, { x: at.clientX, y: at.clientY });
      }, LONG_PRESS_MS);
    }
  };
  const onUp = e => {
    clearT(press);
    touches.delete(e.pointerId);
    if (two) { if (two.ids.includes(e.pointerId)) letGo(); return; }
    const d = drag; drag = null;
    setCursorStyle('');
    if (!d) return;
    if (d.moved) { camera.endDrag(); changed(); return; }
    if (d.afterPinch) return;
    const p = what(e);
    // parity: inp.map-click-zooms-village
    if (p?.village) {
      const v = p.village;
      // a zoom ladder flies to the island and fits it; the classic steps centre it at 2x
      if (!(v.rect && camera.flyTo?.(v.rect))) camera.centerOn({ x: v.x ?? v.cx, y: v.y ?? v.cy }, { animate: true, zoomIn: true });
      changed();
      return;
    }
    if (p?.id && isDemoId(p.id)) return;
    // a host panel hit (the host maps its own hit kinds, engine-host.js): opens with the link it carries, if any
    // (the key goes along too, so the host can find the link of a hit that carries none itself, e.g. a token)
    if (p?.panel) { const k = String(p.panel); (openPanel || (h => fire('va:panel', { href: h })))(k.startsWith('link:') ? k.slice(5) : null, k); return; }
    app.select(p ? p.id : null, { fromVillage: true, pan: false });   // parity: inp.click-select
  };
  const onCancel = e => {
    clearT(press);
    touches.delete(e.pointerId);
    if (two) { if (two.ids.includes(e.pointerId)) letGo(); return; }
    if (drag?.moved) camera.endDrag(); drag = null; setCursorStyle('');
  };
  const onLeave = () => { if (st.hover || st.hoverPanel || st.hoverVil) { st.hover = st.hoverPanel = st.hoverVil = null; changed(); } if (!drag) setCursorStyle(''); };
  // parity: inp.double-click-terminal
  // a double click on an island's ground (no agent there) flies to that island, at any zoom (a zoom ladder only)
  const onDbl = e => {
    const p = what(e);
    if (p?.id && !p.village && !isDemoId(p.id)) { app.activate(p.id, { x: e.clientX, y: e.clientY }); return; }
    if (p?.id || p?.panel || !camera.flyTo) return;
    const c = css(e), v = villageAt?.(c.x, c.y, { any: true });
    if (v?.rect && camera.flyTo(v.rect)) changed();
  };
  // parity: inp.right-click-long-press-menu
  const onCtx = e => {
    const p = what(e);
    if (!p?.id) return;
    e.preventDefault();
    if (isDemoId(p.id)) return;
    const kb = e.clientX === 0 && e.clientY === 0;
    app.menu(p.id, kb ? screenAt(p.id) : { x: e.clientX, y: e.clientY });
  };
  // parity: camera.wheel-anchor. A camera with a zoom ladder zooms smoothly: wheel and trackpad pinch (wheel + ctrlKey), and
  // WebKit's gesture events (Safari, WKWebView), whose scale counts from the gesture's start. While a gesture event
  // sequence runs, the pinch's ctrl-wheel events (if the engine also sends them) are left out so it does not count twice.
  // Two fingers on a touchscreen are pinchMove's: what the browser also sends for them (iOS Safari: gestures) is left out.
  let pinch0 = null;   // { scale } at the last gesture event
  const onWheel = e => { e.preventDefault(); if ((pinch0 || touches.size) && e.ctrlKey) return; camera.wheel(e.deltaY, css(e), e); };
  const onGesture = e => {
    e.preventDefault?.();
    if (touches.size) return;
    if (e.type === 'gestureend') { pinch0 = null; return; }
    const s = Number(e.scale) > 0 ? Number(e.scale) : 1;
    if (e.type === 'gesturestart' || !pinch0) { pinch0 = { scale: s }; return; }
    const f = s / pinch0.scale;
    pinch0.scale = s;
    camera.pinch(f, css(e));
  };
  // parity: inp.keyboard-cycle-by-bucket, inp.keyboard-enter-select, inp.keyboard-menu-keys
  const onKey = e => {
    const sel = () => st.cursor || selected?.() || null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const ids = order() || [];
      if (!ids.length) return;
      const i = ids.indexOf(sel());
      st.cursor = ids[(i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
      const c = centerFor(st.cursor);
      if (c) camera.centerOn(c, { animate: true });
      changed();
    } else if (e.key === 'Enter' && st.cursor) { e.preventDefault(); app.select(st.cursor, { fromVillage: true }); }
    else if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && sel()) { e.preventDefault(); app.menu(sel(), screenAt(sel())); }
  };
  const onBlur = () => { if (st.cursor) { st.cursor = null; changed(); } };

  const L = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onCancel], ['pointerleave', onLeave],
    ['dblclick', onDbl], ['contextmenu', onCtx], ['wheel', onWheel, { passive: false }], ['keydown', onKey], ['blur', onBlur],
    ...(camera.zooms ? [['gesturestart', onGesture], ['gesturechange', onGesture], ['gestureend', onGesture]] : [])];
  for (const [n, f, o] of L) cv.addEventListener(n, f, o);
  function detach() { clearT(press); for (const [n, f, o] of L) cv.removeEventListener?.(n, f, o); }
  return api;
}
