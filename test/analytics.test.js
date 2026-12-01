import test from 'node:test';
import assert from 'node:assert/strict';
import { recordEquity, portfolioStats, sectorExposure, tradeRs, rebased, maxDrawdownPct } from '../analytics.js';
import { newAccount, placeOrder, processOrders } from '../core.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('equity snapshots: one per day, replaced on the same day, capped', () => {
  let log = recordEquity([], '2026-11-27', 100000, 600);
  log = recordEquity(log, '2026-11-30', 101000, 606);
  log = recordEquity(log, '2026-11-30', 102000, 612);
  assert.deepEqual(log.map((r) => r.equity), [100000, 102000]);
  let big = [];
  for (let d = 1; d <= 30; d++) big = recordEquity(big, `2026-01-${String(d).padStart(2, '0')}`, d, null, 10);
  assert.equal(big.length, 10);
  assert.equal(big[0].date, '2026-01-21');
});

test('stats with zero, one and many snapshots', () => {
  const zero = portfolioStats([], []);
  assert.equal(zero.days, 0);
  assert.equal(zero.totalPct, null);
  assert.equal(zero.bestDay, null);
  const one = portfolioStats([{ date: '2026-11-30', equity: 100000, spy: 600 }], []);
  assert.equal(one.totalPct, 0);
  assert.equal(one.maxDDPct, 0);
  assert.equal(one.bestDay, null, 'a day-over-day change needs two days');
  const many = portfolioStats([
    { date: 'd1', equity: 100000, spy: 600 }, { date: 'd2', equity: 110000, spy: 606 },
    { date: 'd3', equity: 99000, spy: 594 }, { date: 'd4', equity: 104500, spy: 612 },
  ], []);
  near(many.totalPct, 4.5);
  near(many.spyPct, 2);
  near(many.maxDDPct, 10);
  assert.equal(many.bestDay.date, 'd2'); near(many.bestDay.pct, 10);
  assert.equal(many.worstDay.date, 'd3'); near(many.worstDay.pct, -10);
});

test('expectancy in R uses the stop distance from the real paper engine', () => {
  const acct = newAccount(100000);
  const risk = { maxPositionPct: 100, maxDailyLossPct: 50, riskPerTradePct: 5, cooloffUntil: 0, slippageBps: 0 };
  // Buy 100 at 100 with a stop at 95 (1R = $500), sell at 110: +$1,000 = +2R
  placeOrder(acct, { symbol: 'X', side: 'buy', qty: 100, type: 'market', stop: 95 }, 100, risk);
  acct.orders = [];
  placeOrder(acct, { symbol: 'X', side: 'sell', qty: 100, type: 'market' }, 110, risk);
  // Buy 100 at 100 with a stop at 90 (1R = $1,000), the stop fills at 90: -1R
  placeOrder(acct, { symbol: 'Y', side: 'buy', qty: 100, type: 'market', stop: 90 }, 100, risk);
  processOrders(acct, { Y: 90 }, undefined, risk);
  const rs = tradeRs(acct.fills);
  assert.deepEqual(rs.map((t) => Math.round(t.r * 100) / 100), [2, -1]);
  const st = portfolioStats([], acct.fills);
  assert.equal(st.rBasis, 'stop');
  near(st.expectancyR, 0.5);
  near(st.winRate, 0.5);
});

test('without stops, the average loss stands in for 1R', () => {
  const fills = [
    { id: 1, time: '1', symbol: 'A', side: 'buy', qty: 1, price: 10 }, { id: 2, time: '2', symbol: 'A', side: 'sell', qty: 1, price: 13, realized: 300 },
    { id: 3, time: '3', symbol: 'B', side: 'buy', qty: 1, price: 10 }, { id: 4, time: '4', symbol: 'B', side: 'sell', qty: 1, price: 9, realized: -100 },
  ];
  const st = portfolioStats([], fills);
  assert.equal(st.rBasis, 'avgLoss');
  near(st.expectancyR, 1); // (+3R - 1R) / 2
  assert.equal(portfolioStats([], fills.slice(0, 2)).expectancyR, null, 'no losses yet: R is undefined');
});

test('sector exposure groups by sector ETF names', () => {
  const ex = sectorExposure({ AAPL: { qty: 10, avg: 100 }, MSFT: { qty: 5, avg: 200 }, XOM: { qty: 20, avg: 50 }, ZZZZ: { qty: 1, avg: 1000 } }, { AAPL: 150 });
  assert.deepEqual(ex.map((e) => e.sector), ['Technology', 'Energy', 'Other']);
  near(ex[0].value, 2500);
  near(ex.reduce((s, e) => s + e.pct, 0), 100);
  assert.deepEqual(sectorExposure({}, {}), []);
});

test('rebased curve starts at 100 for the account and SPY', () => {
  const r = rebased([{ date: 'a', equity: 200, spy: null }, { date: 'b', equity: 220, spy: 50 }, { date: 'c', equity: 210, spy: 55 }]);
  const r2 = (x) => (x == null ? null : Math.round(x * 1e6) / 1e6);
  assert.deepEqual(r.map((x) => r2(x.account)), [100, 110, 105]);
  assert.deepEqual(r.map((x) => r2(x.spy)), [null, 100, 110]);
  assert.equal(maxDrawdownPct([100, 120, 90, 130]), 25);
});
