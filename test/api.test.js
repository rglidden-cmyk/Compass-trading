import test from 'node:test';
import assert from 'node:assert/strict';

function fakeRes() {
  return {
    statusCode: 0, headers: {}, body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(s) { this.body = JSON.parse(s); },
  };
}
const req = (url, extra = {}) => ({ url, method: 'GET', headers: {}, ...extra });
const json = (data, ok = true, status = 200) => ({ ok, status, json: async () => data, text: async () => JSON.stringify(data) });

const market = (await import('../api/market.js')).default;
const status = (await import('../api/status.js')).default;
const { extractAnnual } = await import('../api/fundamentals.js');

test('status reports demo mode with no keys, never leaks values', () => {
  delete process.env.ALPACA_KEY_ID; delete process.env.ALPACA_SECRET_KEY; delete process.env.ANTHROPIC_API_KEY;
  const res = fakeRes();
  status(req('/api/status'), res);
  assert.equal(res.body.marketData, 'demo');
  assert.equal(res.body.ask, false);
});

test('market: demo bars, snapshots, news and movers', async () => {
  for (const [url, check] of [
    ['/api/market?fn=bars&symbol=AAPL&range=1Y', (b) => { assert.equal(b.demo, true); assert.ok(b.bars.length > 200); assert.ok(b.bars.every((x) => x.h >= Math.max(x.o, x.c) && x.l <= Math.min(x.o, x.c))); }],
    ['/api/market?fn=bars&symbol=AAPL&range=1D', (b) => { assert.equal(b.timeframe, '5Min'); assert.ok(b.bars.length >= 1 && b.bars.length <= 78, 'one session'); assert.equal(new Set(b.bars.map((x) => x.t.slice(0, 10))).size, 1, 'only the latest session'); }],
    ['/api/market?fn=snapshots&symbols=AAPL,MSFT', (b) => { assert.equal(b.snapshots.length, 2); assert.ok(b.snapshots[0].price > 0); }],
    ['/api/market?fn=news&symbols=AAPL', (b) => assert.ok(b.news[0].headline.startsWith('[DEMO]'))],
    ['/api/market?fn=movers', (b) => { assert.equal(b.gainers.length, 5); assert.ok(b.gainers[0].percent_change >= b.losers[0].percent_change); }],
  ]) {
    const res = fakeRes();
    await market(req(url), res);
    assert.equal(res.statusCode, 200, url);
    check(res.body);
  }
});

test('market: demo data is stable for the same symbol and day', async () => {
  const a = fakeRes(); const b = fakeRes();
  await market(req('/api/market?fn=snapshots&symbols=NVDA'), a);
  await market(req('/api/market?fn=snapshots&symbols=NVDA'), b);
  assert.equal(a.body.snapshots[0].price, b.body.snapshots[0].price);
});

test('market: replay history (MAX daily and one past day)', async () => {
  let res = fakeRes();
  await market(req('/api/market?fn=bars&symbol=AAPL&range=MAX'), res);
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.bars.length > 2000);
  res = fakeRes();
  await market(req('/api/market?fn=bars&symbol=AAPL&day=2024-03-15'), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.bars.length, 78);
  assert.ok(res.body.bars.every((b) => b.t.startsWith('2024-03-15')));
  assert.match(res.headers['cache-control'], /s-maxage=86400/);
  const { inRegularSession } = await import('../api/market.js');
  assert.equal(inRegularSession('2024-03-15T13:35:00Z'), true); // 9:35 ET (daylight time)
  assert.equal(inRegularSession('2024-01-15T13:35:00Z'), false); // 8:35 ET (standard time)
  assert.equal(inRegularSession('2024-01-15T20:55:00Z'), true); // 3:55 ET
});

test('demo data follows the NYSE calendar: trading days only, DST-safe sessions, early closes', async () => {
  const { demoBars, nyInstant } = await import('../api/_lib.js');
  const { isTradingDay } = await import('../calendar.js');
  const daily = demoBars('AAPL', '1Day', 2600, Date.parse('2026-11-30T23:00:00Z'));
  assert.equal(daily.length, 2600);
  assert.ok(daily.every((b) => isTradingDay(b.t.slice(0, 10))), 'no weekends or holidays');
  assert.equal(daily.at(-1).t.slice(0, 10), '2026-11-30');
  assert.ok(!daily.some((b) => b.t.startsWith('2026-11-26')), 'Thanksgiving skipped');
  assert.equal(new Date(nyInstant('2024-07-15', 570)).toISOString(), '2024-07-15T13:30:00.000Z', '9:30 EDT');
  assert.equal(new Date(nyInstant('2024-01-15', 570)).toISOString(), '2024-01-15T14:30:00.000Z', '9:30 EST');
  let res = fakeRes();
  await market(req('/api/market?fn=bars&symbol=AAPL&day=2024-07-15'), res);
  assert.equal(res.body.bars[0].t, '2024-07-15T13:30:00.000Z', 'summer sessions start at 9:30 ET');
  res = fakeRes();
  await market(req('/api/market?fn=bars&symbol=AAPL&day=2025-11-28'), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.bars.length, 42, 'early close: 9:30 to 13:00');
  assert.equal(res.body.bars.at(-1).t, '2025-11-28T17:55:00.000Z', 'last bar 12:55 ET');
  res = fakeRes();
  await market(req('/api/market?fn=bars&symbol=AAPL&day=2025-07-04'), res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.holiday, 'Independence Day');
  assert.equal(res.body.nextOpen, '2025-07-07');
});

test('demo prices: realistic levels, one consistent history, intraday that matches the daily bar', async () => {
  const { demoBars, demoDayBars, demoSnapshot, DEMO_REF } = await import('../api/_lib.js');
  const now = Date.parse('2026-11-30T23:00:00Z'); // after the close
  const max = demoBars('GLD', '1Day', 3650, now);
  const six = demoBars('GLD', '1Day', 126, now);
  assert.deepEqual(six, max.slice(-126), 'every range is a slice of the same history');
  const anchor = max.find((b) => b.t.startsWith('2026-11-27'));
  assert.equal(anchor.c, DEMO_REF.GLD, 'passes through the reference level on the anchor day');
  const snap = demoSnapshot('GLD', now);
  assert.equal(snap.price, max.at(-1).c, 'the quote matches the chart');
  assert.equal(snap.prevClose, max.at(-2).c);
  assert.ok(snap.price > 200 && snap.price < 600, `GLD looks like GLD (${snap.price})`);
  assert.deepEqual(demoBars('GLD', '1Day', 50, now), demoBars('GLD', '1Day', 50, now), 'deterministic');
  const day = max.find((b) => b.t.startsWith('2026-11-24'));
  const intra = demoDayBars('GLD', '2026-11-24');
  assert.equal(intra.length, 78);
  assert.equal(intra[0].o, day.o, 'the session opens at the daily open');
  assert.equal(intra.at(-1).c, day.c, 'and closes at the daily close');
  assert.ok(intra.every((b) => b.h <= day.h && b.l >= day.l && b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c)), 'inside the daily range');
  // During a session the quote follows the latest 5-minute bar.
  const midday = Date.parse('2026-11-30T17:02:00Z'); // 12:02 ET
  const live = demoSnapshot('AAPL', midday);
  const partial = demoDayBars('AAPL', '2026-11-30', midday);
  assert.equal(partial.length, 30, '9:30 to 12:00 is 30 finished bars');
  assert.equal(live.price, partial.at(-1).c);
  const daily = demoBars('AAPL', '1Day', 2, midday);
  assert.equal(daily[1].t.slice(0, 10), '2026-11-30', "today's unfinished bar comes last during a session");
  assert.equal(daily[1].c, live.price, 'so the daily chart ends at the live quote');
  assert.equal(live.prevClose, daily[0].c);
});

test('filings: key reports with links, insider filings in the last 90 days', async () => {
  const { extractFilings } = await import('../api/filings.js');
  const sub = {
    cik: '0000320193',
    filings: { recent: {
      form: ['4', '8-K', '4', '10-Q', 'SC 13G', '4', '10-K'],
      filingDate: ['2026-11-25', '2026-11-20', '2026-10-01', '2026-10-31', '2026-10-15', '2026-07-01', '2026-10-30'],
      accessionNumber: ['0001-26-000001', '0001-26-000002', '0001-26-000003', '0001-26-000004', '0001-26-000005', '0001-26-000006', '0001-26-000007'],
      primaryDocument: ['x1.xml', 'a8k.htm', 'x2.xml', 'q.htm', 's.htm', 'x3.xml', 'k.htm'],
      reportDate: ['', '2026-11-19', '', '2026-09-27', '', '', '2026-09-27'],
      items: ['', '2.02,9.01', '', '', '', '', ''],
    } },
  };
  const out = extractFilings(sub, '2026-11-30');
  assert.deepEqual(out.filings.map((f) => f.form), ['8-K', '10-Q', '10-K'], 'only key report types, newest first');
  assert.equal(out.filings[0].items, '2.02,9.01');
  assert.equal(out.filings[0].url, 'https://www.sec.gov/Archives/edgar/data/320193/000126000002/a8k.htm');
  assert.equal(out.insider.last90Days, 2, 'the July Form 4 is outside 90 days');
  assert.deepEqual(extractFilings({}, '2026-11-30'), { filings: [], insider: { last90Days: 0, recent: [] } });
});

test('market: rejects bad input', async () => {
  for (const url of ['/api/market?fn=bars&symbol=<script>', '/api/market?fn=snapshots&symbols=', '/api/market?fn=nope', '/api/market?fn=bars&symbol=AAPL&day=2099-01-01', '/api/market?fn=bars&symbol=AAPL&day=garbage']) {
    const res = fakeRes();
    await market(req(url), res);
    assert.equal(res.statusCode, 400, url);
  }
});

test('market: Alpaca responses are mapped correctly', async () => {
  process.env.ALPACA_KEY_ID = 'k'; process.env.ALPACA_SECRET_KEY = 's';
  const seen = [];
  globalThis.fetch = async (url, opts) => {
    seen.push({ url: String(url), headers: opts?.headers });
    if (url.includes('/snapshots')) return json({ AAPL: { latestTrade: { p: 201.5, t: '2026-11-27T20:59:00Z' }, dailyBar: { o: 199, h: 202, l: 198, c: 201, v: 5e6 }, prevDailyBar: { c: 200 } } });
    if (url.includes('/bars')) return json({ bars: [{ t: '2026-11-26T05:00:00Z', o: 1, h: 2, l: 0.5, c: 1.5, v: 10, n: 3, vw: 1.2 }], next_page_token: null });
    if (url.includes('/news')) return json({ news: [{ headline: 'H', summary: 'S', source: 'benzinga', url: 'https://x', created_at: '2026-11-27T10:00:00Z', symbols: ['AAPL'] }] });
    if (url.includes('/movers')) return json({ gainers: [{ symbol: 'ABC', price: 3, percent_change: 40, volume: 1e6 }], losers: [] });
    if (url.includes('most-actives')) return json({ most_actives: [{ symbol: 'NVDA', volume: 9e7, trade_count: 5e5 }] });
    return json({}, false, 404);
  };
  let res = fakeRes();
  await market(req('/api/market?fn=snapshots&symbols=AAPL'), res);
  assert.deepEqual(res.body.snapshots[0], { symbol: 'AAPL', price: 201.5, prevClose: 200, open: 199, high: 202, low: 198, volume: 5e6, time: '2026-11-27T20:59:00Z' });
  assert.equal(seen[0].headers['APCA-API-KEY-ID'], 'k');
  assert.match(seen[0].url, /feed=iex/);
  res = fakeRes();
  await market(req('/api/market?fn=bars&symbol=AAPL&range=1Y'), res);
  assert.deepEqual(res.body.bars[0], { t: '2026-11-26T05:00:00Z', o: 1, h: 2, l: 0.5, c: 1.5, v: 10 });
  assert.match(res.headers['cache-control'], /s-maxage=300/);
  res = fakeRes();
  await market(req('/api/market?fn=news&symbols=AAPL'), res);
  assert.equal(res.body.news[0].source, 'benzinga');
  res = fakeRes();
  await market(req('/api/market?fn=movers'), res);
  assert.equal(res.body.gainers[0].symbol, 'ABC');
  assert.equal(res.body.actives[0].symbol, 'NVDA');
  // provider error -> 502, not a crash
  globalThis.fetch = async () => json({ message: 'forbidden' }, false, 403);
  res = fakeRes();
  await market(req('/api/market?fn=snapshots&symbols=AAPL'), res);
  assert.equal(res.statusCode, 502);
  delete process.env.ALPACA_KEY_ID; delete process.env.ALPACA_SECRET_KEY;
});

test('fundamentals: picks annual frames and latest concept', () => {
  const facts = { facts: {
    'us-gaap': {
      Revenues: { units: { USD: [{ frame: 'CY2019', val: 50 }] } },
      RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [
        { frame: 'CY2023', val: 383 }, { frame: 'CY2024', val: 391 }, { frame: 'CY2024Q3', val: 95 }, { val: 999 },
      ] } },
      NetIncomeLoss: { units: { USD: [{ frame: 'CY2023', val: 97 }, { frame: 'CY2024', val: 94 }] } },
      EarningsPerShareDiluted: { units: { 'USD/shares': [{ frame: 'CY2024', val: 6.08 }] } },
      Assets: { units: { USD: [{ frame: 'CY2024Q4I', val: 365 }, { frame: 'CY2024Q2I', val: 1 }] } },
    },
    dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2024-10-18', val: 15e9 }, { end: '2025-01-17', val: 14.9e9 }] } } },
  } };
  const out = extractAnnual(facts);
  assert.equal(out.years[0].year, 2024);
  assert.equal(out.years[0].revenue, 391);
  assert.equal(out.years[0].netIncome, 94);
  assert.equal(out.years[0].eps, 6.08);
  assert.equal(out.years[0].assets, 365);
  assert.equal(out.years[1].revenue, 383);
  assert.equal(out.sharesOutstanding, 14.9e9);
});

test('ask: disabled without key, grounded call and daily cap with key', async () => {
  const askMod = await import('../api/ask.js');
  let res = fakeRes();
  await askMod.default(req('/api/ask', { method: 'POST', body: { question: 'hi' } }), res);
  assert.equal(res.body.disabled, true);

  process.env.ANTHROPIC_API_KEY = 'test';
  process.env.ASK_DAILY_LIMIT = '2';
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push(String(url));
    if (String(url).includes('anthropic')) {
      const body = JSON.parse(opts.body);
      assert.match(body.system, /trading counsel/);
      assert.match(body.system, /PAPER account/);
      assert.match(body.system, /never suggest more risk than the plan/i);
      assert.match(body.messages[0].content, /DEMO|price/);
      assert.match(body.messages[0].content, /"counsel":\{"asOf"/, 'the counsel quant read grounds the answer');
      return json({ content: [{ type: 'text', text: 'Teaching answer.' }] });
    }
    return json({}, false, 500);
  };
  const ask = () => { const r = fakeRes(); return askMod.default(req('/api/ask', { method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' }, body: { question: 'Why did AAPL move?', symbol: 'AAPL' } }), r).then(() => r); };
  res = await ask();
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.answer, 'Teaching answer.');
  assert.equal(res.body.grounded.symbol, 'AAPL');
  assert.ok(res.body.grounded.quote.price > 0); // demo quote used for grounding
  assert.equal(typeof res.body.grounded.counsel.score, 'number');
  assert.ok(res.body.grounded.counsel.plan.stop < res.body.grounded.counsel.plan.entry);
  res = await ask();
  assert.equal(res.statusCode, 200);
  res = await ask();
  assert.equal(res.statusCode, 429);
  assert.ok(calls.filter((u) => u.includes('anthropic')).length === 2);
  delete process.env.ANTHROPIC_API_KEY;
});

test('ask: works with Groq instead of Anthropic', async () => {
  const askMod = await import('../api/ask.js');
  delete process.env.ANTHROPIC_API_KEY;
  process.env.AI_PROVIDER = 'groq';
  process.env.GROQ_API_KEY = 'test-groq';
  process.env.ASK_DAILY_LIMIT = '50';
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('api.groq.com')) {
      const body = JSON.parse(opts.body);
      assert.match(body.messages[0].content, /trading counsel/);
      assert.match(body.messages[1].content, /QUESTION/);
      return json({ choices: [{ message: { content: 'Groq answer.' } }], usage: { prompt_tokens: 100, completion_tokens: 20 } });
    }
    return json({}, false, 500);
  };
  const res = fakeRes();
  await askMod.default(req('/api/ask', { method: 'POST', headers: { 'x-forwarded-for': '9.9.9.9' }, body: { question: 'What is the trend?' } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.answer, 'Groq answer.');
  assert.equal(res.body.provider, 'groq');
  assert.equal(res.body.usage.inputTokens, 100);
  delete process.env.GROQ_API_KEY; delete process.env.AI_PROVIDER;
});

test('ask limits: shared Upstash counters when configured, hashed IPs, memory fallback when it is down', async () => {
  const { allow, askStore } = await import('../api/ask.js');
  process.env.ASK_DAILY_LIMIT = '2';
  process.env.ASK_GLOBAL_DAILY_LIMIT = '500';
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io/';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'tok';
  assert.equal(askStore(), 'upstash');
  const db = new Map();
  const seen = [];
  globalThis.fetch = async (url, opts) => {
    assert.equal(String(url), 'https://example.upstash.io/pipeline');
    assert.equal(opts.headers.Authorization, 'Bearer tok');
    const cmds = JSON.parse(opts.body);
    seen.push(...cmds.map((c) => c[1]));
    return json(cmds.map(([op, key]) => ({ result: op === 'INCR' ? db.set(key, (db.get(key) || 0) + 1).get(key) : 1 })));
  };
  const day = new Date('2026-11-30T12:00:00Z');
  assert.equal(await allow('9.9.9.9', day), true);
  assert.equal(await allow('9.9.9.9', day), true);
  assert.equal(await allow('9.9.9.9', day), false, 'third question of the day is refused');
  assert.equal(await allow('8.8.8.8', day), true, 'another visitor has their own count');
  assert.ok(seen.every((k) => k.startsWith('compass:ask:2026-11-30:')));
  assert.ok(!seen.some((k) => k.includes('9.9.9.9')), 'raw IPs are never stored');
  assert.equal(db.get('compass:ask:2026-11-30:global'), 4);
  globalThis.fetch = async () => json({}, false, 500);
  assert.equal(await allow('7.7.7.7', day), true, 'falls back to this server\'s own counts when Upstash is down');
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  assert.equal(askStore(), 'memory');
  const st = fakeRes();
  status(req('/api/status'), st);
  assert.equal(st.body.version, 'beta-0.9');
  assert.equal(st.body.askLimitStore, 'memory');
  assert.ok(!JSON.stringify(st.body).includes('tok'));
});

test('fundamentals are point-in-time: each year carries its filing date, and asOf hides unfiled years', async () => {
  const { asOf } = await import('../api/fundamentals.js');
  const facts = { facts: { 'us-gaap': {
    Revenues: { units: { USD: [{ frame: 'CY2023', val: 383, filed: '2024-02-02' }, { frame: 'CY2024', val: 391, filed: '2025-01-31' }] } },
    NetIncomeLoss: { units: { USD: [{ frame: 'CY2023', val: 97, filed: '2024-02-02' }, { frame: 'CY2024', val: 94, filed: '2025-02-03' }] } },
  } } };
  const out = extractAnnual(facts);
  assert.equal(out.years[0].filed, '2025-02-03', 'a year is public only once all its figures are filed');
  assert.equal(out.years[1].filed, '2024-02-02');
  assert.deepEqual(asOf(out.years, '2025-01-31').map((r) => r.year), [2023]);
  assert.deepEqual(asOf(out.years, '2025-02-03').map((r) => r.year), [2024, 2023]);
  assert.deepEqual(asOf(out.years, '2023-12-31'), []);
});

test('macro: unavailable without a key; with one, FRED series become labelled regimes with evidence', async () => {
  const { getMacro } = await import('../api/macro.js');
  delete process.env.FRED_API_KEY;
  assert.equal((await getMacro()).available, false);
  process.env.FRED_API_KEY = 'test';
  const months = (n, f) => Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(2023, i, 1)); return { date: d.toISOString().slice(0, 10), value: String(f(i)) }; });
  const daily = (n, f) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2023, 0, 1) + i * 86400000).toISOString().slice(0, 10), value: i % 50 === 7 ? '.' : String(f(i)) }));
  const series = {
    DGS10: daily(1000, (i) => 3.5 + i * 0.002), DGS2: daily(1000, (i) => 4.8 - i * 0.0005),
    CPIAUCSL: months(36, (i) => 300 * 1.003 ** i), UNRATE: months(36, (i) => (i > 30 ? 4.6 : 3.8)), FEDFUNDS: months(36, () => 4.33),
  };
  const fetchImpl = async (url) => { const id = new URL(url).searchParams.get('series_id'); return { ok: true, json: async () => ({ observations: series[id] }) }; };
  const m = await getMacro(fetchImpl, Date.UTC(2025, 9, 1));
  assert.equal(m.available, true);
  assert.ok(m.labels.includes('Rising rates'), m.labels.join(', '));
  assert.ok(m.labels.some((l) => /yield curve/.test(l)));
  assert.ok(m.inflation && Math.abs(m.inflation.yoy - (1.003 ** 12 - 1)) < 1e-9);
  assert.ok(m.labour.signal && m.labels.some((l) => /Sahm/.test(l)));
  assert.ok(m.evidence.length >= 4 && m.errors.length === 0);
  delete process.env.FRED_API_KEY;
});
