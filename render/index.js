// Public entry of the Canvas2D renderer: sprites, ground, depth, labels, badges, effects and the camera math.
// Other areas import the renderer only through this file (tools/boundary-lint.mjs).
export { FINE_ZOOMS, MAP_ZOOMS, ZOOMS, clampCamera, clampZoom, cssToWorld, fitCamera, nearestZoom, stepZoom, tileRectScreen, worldToCss, worldToDevice, zoomAt } from './camera.js';
export { FPS, ariaSummary, artState, bucketOrder, debugClusters, debugHits, debugHomes, debugItems, debugOutdoors, debugWalkers, devParams, nextFrame, nightFrame, prNumber, projectCounts, townWater } from './debug/compat.js';
export { drawGridDebug } from './debug/grid-view.js';
export { createEventFx, runEvents } from './event-fx.js';
export { drawBadges, layoutBadges } from './overlay/badges.js';
export { createLabelLayer } from './overlay/dom-labels.js';
export { labelBlockers, labelCands, layoutLabels } from './overlay/labels.js';
export { imageAlphaAt, pick } from './pick.js';
export { createRenderer } from './renderer.js';
