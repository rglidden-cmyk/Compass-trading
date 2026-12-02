// A small request cache: memory first, then an optional persistent store, then the network.
// Identical requests in flight share one fetch. Pure: no DOM (the store is passed in).

/**
 * fetchJson(key) -> Promise<value> does the real request.
 * store (optional): { get(key) -> Promise<{ t, v } | undefined>, set(key, { t, v }) -> Promise }.
 * get(key, ttlMs, { persist }) returns a value no older than ttlMs.
 */
export function createCachedFetch({ fetchJson, store = null, now = () => Date.now() }) {
  const mem = new Map();
  const inflight = new Map();
  // Hit/miss counters for the System monitor: memory hits, persistent-store hits, shared in-flight requests, network.
  const stats = { memory: 0, store: 0, shared: 0, network: 0, errors: 0 };
  async function load(key, ttl, persist) {
    if (persist && store) {
      try {
        const s = await store.get(key);
        if (s && now() - s.t < ttl) { mem.set(key, s); stats.store++; return s.v; }
      } catch { /* a broken store never blocks a request */ }
    }
    stats.network++;
    let v;
    try { v = await fetchJson(key); } catch (e) { stats.errors++; throw e; }
    const rec = { t: now(), v };
    mem.set(key, rec);
    if (persist && store) Promise.resolve().then(() => store.set(key, rec)).catch(() => {});
    return v;
  }
  async function get(key, ttl, { persist = false } = {}) {
    const m = mem.get(key);
    if (m && now() - m.t < ttl) { stats.memory++; return m.v; }
    if (inflight.has(key)) { stats.shared++; return inflight.get(key); }
    const p = load(key, ttl, persist);
    inflight.set(key, p);
    try { return await p; } finally { inflight.delete(key); }
  }
  return { get, mem, inflight, stats, clear: () => mem.clear() };
}
