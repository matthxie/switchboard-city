// The default key-value store of createVillage: in memory, so nothing persists unless the host passes its own
// ({ get(key, fallback), set(key, value) }, e.g. a localStorage wrapper).
/** @returns {{ get(key: string, fallback?: any): any, set(key: string, value: any): void }} */
export function memoryStore(seed = {}) {
  const m = new Map(Object.entries(seed));
  return { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => { m.set(k, v); } };
}
/** A store over a Web Storage object (localStorage), JSON-encoded. A read or write that fails is ignored. */
export function webStore(storage) {
  return {
    get(k, d) { try { const v = storage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { storage.setItem(k, JSON.stringify(v)); } catch { /* full or unavailable */ } },
  };
}
