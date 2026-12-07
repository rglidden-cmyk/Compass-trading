// The paper record's price history must start on a fixed date, not a rolling window (see scripts/_data.mjs). These
// tests use a stand-in for Alpaca, so they need no keys and send nothing over the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchDailySince, fetchUniverse } from '../scripts/_data.mjs';

const bar = (d, c) => ({ t: `${d}T05:00:00Z`, o: c, h: c, l: c, c, v: 100, n: 7, vw: c });

/** A stand-in for Alpaca's bars endpoint that serves `pages` in order and records every request. */
function fakeAlpaca(pages) {
  const calls = [];
  const impl = async (url) => {
    const u = new URL(url);
    calls.push(u);
    const i = u.searchParams.get('page_token') ? Number(u.searchParams.get('page_token')) : 0;
    return new Response(JSON.stringify({ bars: pages[i], next_page_token: i + 1 < pages.length ? String(i + 1) : null }), { status: 200 });
  };
  return { impl, calls };
}

test('fetchDailySince asks for adjusted daily bars from the fixed date and follows every page', async () => {
  const { impl, calls } = fakeAlpaca([[bar('2018-11-01', 1), bar('2018-11-02', 2)], [bar('2018-11-05', 3)]]);
  const bars = await fetchDailySince('SPY', '2016-12-05', impl);
  assert.equal(calls.length, 2);
  for (const u of calls) {
    assert.match(u.pathname, /\/v2\/stocks\/SPY\/bars$/);
    assert.equal(u.searchParams.get('start'), '2016-12-05T00:00:00Z');
    assert.equal(u.searchParams.get('timeframe'), '1Day');
    assert.equal(u.searchParams.get('adjustment'), 'all');
    assert.equal(u.searchParams.get('feed'), 'iex');
  }
  assert.deepEqual(bars.map((b) => b.c), [1, 2, 3]);
  assert.deepEqual(Object.keys(bars[0]), ['t', 'o', 'h', 'l', 'c', 'v'], 'only the fields the rolling fetch returns');
});

test('fetchUniverse with `since` uses the fixed date when keys exist, and stays simulated without them', async () => {
  const saved = { id: process.env.ALPACA_KEY_ID, secret: process.env.ALPACA_SECRET_KEY };
  try {
    process.env.ALPACA_KEY_ID = 'test-id'; process.env.ALPACA_SECRET_KEY = 'test-secret';
    const { impl, calls } = fakeAlpaca([[bar('2020-07-27', 10)]]);
    const r = await fetchUniverse(['IEF'], { since: '2016-12-05', pauseMs: 0, log: () => {}, fetchImpl: impl });
    assert.equal(r.demo, false);
    assert.equal(calls[0].searchParams.get('start'), '2016-12-05T00:00:00Z');
    assert.deepEqual(r.data[0].bars.map((b) => b.c), [10]);

    delete process.env.ALPACA_KEY_ID; delete process.env.ALPACA_SECRET_KEY;
    const d = await fetchUniverse(['IEF'], { since: '2016-12-05', pauseMs: 0, log: () => {} });
    assert.equal(d.demo, true, 'no keys: simulated, and reported as such');
  } finally {
    for (const [k, v] of [['ALPACA_KEY_ID', saved.id], ['ALPACA_SECRET_KEY', saved.secret]]) if (v == null) delete process.env[k]; else process.env[k] = v;
  }
});
