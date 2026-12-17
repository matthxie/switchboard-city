// Your world's skin: its look as plain data (docs/skins.md). The layout hooks never read it, so nothing in this file
// can move a building, a road or a tree. It is laid over your parent's skin key by key (arrays replace whole lists).
// The engine reads `terrain`, `classes`, `sea` and `light`; every other key is read by the look code of the world that
// first declared the skin (agentville.fantasy: see worlds/agentville.fantasy/skin.js for every key and its meaning).
// Plain data only: strings, numbers, arrays, objects. Colours are '#rrggbb'.
export const SKIN = {
  // tint: { toward: '#2b2d5e', amount: 0.25 },   // mix every colour you inherit this far toward one colour (0 none, 1 all)
  // sea: '#14365c',                                // the open sea behind the map
  // terrain: { grass: '#5a8a4a', yard: '#8a7a5a' }, // flat ground colour per terrain type name
  // light: { veil: '#0e1232', glow: '#ffaa46' },   // the night veil and the warm lamp glow
};
export default SKIN;
