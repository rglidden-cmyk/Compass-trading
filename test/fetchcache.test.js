import test from 'node:test';
import assert from 'node:assert/strict';
import { createCachedFetch } from '../fetchcache.js';

function fakeStore() {
  const m = new Map();
  return { m, get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } };
}

test('identical requests in flight share one fetch', async () => {
  let calls = 0;
  let release;
  const gate = new Promise((r) => { release = r; });
  const c = createCachedFetch({ fetchJson: async (k) => { calls++; await gate; return { k }; } });
  const a = c.get('x', 1000), b = c.get('x', 1000), d = c.get('y', 1000);
  release();
  assert.deepEqual(await a, { k: 'x' });
  assert.equal(await a, await b, 'same object');
  await d;
  assert.equal(calls, 2);
  assert.equal(c.inflight.size, 0);
});

test('memory TTL: fresh hits skip the network, stale ones refetch', async () => {
  let t = 0, calls = 0;
  const c = createCachedFetch({ fetchJson: async () => ++calls, now: () => t });
  assert.equal(await c.get('k', 100), 1);
  t = 99; assert.equal(await c.get('k', 100), 1);
  t = 100; assert.equal(await c.get('k', 100), 2);
});

test('persistent store survives a fresh cache (a page reload) within its TTL', async () => {
  let t = 0, calls = 0;
  const store = fakeStore();
  const first = createCachedFetch({ fetchJson: async () => ({ bars: ++calls }), store, now: () => t });
  await first.get('bars:SPY', 300000, { persist: true });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(store.m.has('bars:SPY'));
  const reloaded = createCachedFetch({ fetchJson: async () => ({ bars: ++calls }), store, now: () => t });
  t = 1000;
  assert.deepEqual(await reloaded.get('bars:SPY', 300000, { persist: true }), { bars: 1 });
  assert.equal(calls, 1, 'served from the store');
  t = 400000;
  const later = createCachedFetch({ fetchJson: async () => ({ bars: ++calls }), store, now: () => t });
  assert.deepEqual(await later.get('bars:SPY', 300000, { persist: true }), { bars: 2 }, 'expired entries refetch');
});

test('the backtest worker job gives the same result as a direct backtest, and is structured-clonable', async () => {
  const { runJob } = await import('../backtest.worker.js');
  const { backtest, splitTest } = await import('../strategies.js');
  const bars = Array.from({ length: 600 }, (_, i) => {
    const c = 100 + 20 * Math.sin(i / 25) + i * 0.05;
    return { t: new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString(), o: c - 0.3, h: c + 1, l: c - 1, c, v: 1e6 };
  });
  const out = runJob({ type: 'run', bars, key: 'smaCross', params: { fast: 10, slow: 50 }, opt: { costBps: 5 } });
  const direct = backtest(bars, 'smaCross', { fast: 10, slow: 50 }, { costBps: 5 });
  assert.deepEqual(out.res, direct);
  assert.deepEqual(out.split, splitTest(bars, direct));
  assert.deepEqual(structuredClone(out), out);
  const multi = runJob({ type: 'multi', list: [{ s: 'A', bars }, { s: 'B', err: true }], key: 'buyhold', params: {}, opt: {} });
  assert.equal(multi.rows[0].s, 'A');
  assert.ok(multi.rows[0].m && multi.rows[0].h);
  assert.deepEqual(multi.rows[1], { s: 'B', err: true });
  assert.throws(() => runJob({ type: 'run', bars: bars.slice(0, 100), key: 'smaCross', params: {}, opt: {} }), /Not enough history/);
});

test('a broken store or a failed fetch never poisons the cache', async () => {
  let fail = true;
  const c = createCachedFetch({
    fetchJson: async () => { if (fail) throw new Error('offline'); return 'ok'; },
    store: { get: async () => { throw new Error('idb blocked'); }, set: async () => { throw new Error('quota'); } },
  });
  await assert.rejects(c.get('k', 1000, { persist: true }), /offline/);
  fail = false;
  assert.equal(await c.get('k', 1000, { persist: true }), 'ok');
});
