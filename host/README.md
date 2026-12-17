# host

The host API: `createVillage(host, options) -> Village` (`village.js`; JSDoc types at the top), the input controller,
camera control, idle raster work and the stores (`memoryStore`, `webStore`).

- Public entry: `host/index.js` (also re-exported by the package root `index.js`).
- The host layer is the only place that touches the DOM it is given. Everything app-specific stays in the app or in an
  adapter.

Test only this area: `npm test -- host`.
