// Agentville Frost skin: laid over the skin of agentville.fantasy key by key (objects merge, arrays replace whole lists).
// Every key and what it means: worlds/agentville.fantasy/skin.js.
// The whole fantasy palette is first mixed 45% of the way toward a pale ice blue (tint); the keys below then win.
// `sea` is left to the tint: it meets the island's own water (ground.water.deep) and must be the same colour.
export const SKIN = {
  tint: { toward: '#dbe7f0', amount: 0.45 },
  terrain: { grass: '#c9d6d9', lawn: '#cfdcde', garden: '#bfcdcf', yard: '#b9b4ad', plaza: '#d9dde0', street: '#9ea6ad' },
  classes: { grass: '#c9d6d9', shore: '#e4e1d8', beach: '#e4e1d8', 'harbour-front': '#e4e1d8' },
  light: { veil: '#10203a', glow: '#ffd59a' },
};
export default SKIN;
