// A tiny IndexedDB key-value store for cached price bars. Returns null where IndexedDB isn't available.
const DB = 'compass-cache';
const STORE = 'kv';
const MAX_ENTRIES = 80;

export function idbStore() {
  if (typeof indexedDB === 'undefined') return null;
  let dbp = null;
  const open = () => (dbp ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const out = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(out?.result);
      t.onerror = () => reject(t.error);
    });
  };
  let writes = 0;
  return {
    get: (key) => tx('readonly', (s) => s.get(key)),
    async set(key, rec) {
      await tx('readwrite', (s) => s.put(rec, key));
      if (++writes % 10 === 0) this.prune().catch(() => {});
    },
    /** Keep the newest MAX_ENTRIES entries so the cache can't grow without bound. */
    async prune() {
      const db = await open();
      const all = await new Promise((resolve) => {
        const items = [];
        const req = db.transaction(STORE).objectStore(STORE).openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { items.push([c.key, c.value?.t || 0]); c.continue(); } else resolve(items); };
        req.onerror = () => resolve(items);
      });
      if (all.length <= MAX_ENTRIES) return;
      const drop = all.sort((a, b) => a[1] - b[1]).slice(0, all.length - MAX_ENTRIES).map((x) => x[0]);
      await tx('readwrite', (s) => drop.forEach((k) => s.delete(k)));
    },
  };
}
