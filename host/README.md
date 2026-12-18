# host

The host API: `createVillage(host, options) -> Village` (`village.js`; JSDoc types at the top), the input controller,
camera control, idle raster work and the stores (`memoryStore`, `webStore`).

- Zoom: by default the classic levels (`ZOOMS`, wheel steps per 80 delta). `createVillage(host, { zooms: 'fine' })` (or
  an ascending array) uses a ladder instead (`FINE_ZOOMS`, 1/16 to 6x, every classic level in it): the zoom buttons and
  `key('+'|'-')` step through it; wheel, trackpad pinch (wheel + ctrlKey) and WebKit gesture events zoom smoothly round
  the pointer, and 200 ms after the last event the zoom settles on the nearest level. Gesture frames draw the last frame
  scaled (`renderer.holdFrame`), so nothing is built until it settles; then the view draws once at the level. A saved
  camera with any older zoom still loads (as its nearest level).
- Public entry: `host/index.js` (also re-exported by the package root `index.js`).
- The host layer is the only place that touches the DOM it is given. Everything app-specific stays in the app or in an
  adapter.

Test only this area: `npm test -- host`.
