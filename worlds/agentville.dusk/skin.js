// Agentville Dusk skin: laid over the skin of agentville.fantasy key by key (objects merge, arrays replace whole lists).
// Every key and what it means: worlds/agentville.fantasy/skin.js.
// The whole fantasy palette is first mixed 40% of the way toward a dusk violet (tint); the keys below then win.
export const SKIN = {
  tint: { toward: '#3a3466', amount: 0.4 },
  sea: '#16305a',
  terrain: { grass: '#4d6b52', lawn: '#4f7356', garden: '#56704c', yard: '#7a6a5e', plaza: '#a89aa8', street: '#7c7482' },
  classes: { grass: '#4d6b52', shore: '#b8a888', beach: '#b8a888', 'harbour-front': '#b8a888' },
  light: { veil: '#141030', glow: '#ff9a5a' },
};
export default SKIN;
