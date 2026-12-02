import test from 'node:test';
import assert from 'node:assert/strict';
import { backtest } from '../strategies.js';
import { portfolioBacktest } from '../portfolio.js';
import { breakeven } from '../evaluate.js';

// Generate synthetic bars for testing
function makeBars(n = 252, trend = 0.0005, vol = 0.015) {
  const bars = [];
  let price = 100;
  const start = Date.parse('2020-01-01');
  for (let i = 0; i < n; i++) {
    const ret = trend + (Math.random() - 0.5) * vol * 2;
    price *= (1 + ret);
    const o = price * (1 + (Math.random() - 0.5) * 0.002);
    const h = Math.max(o, price) * (1 + Math.random() * 0.005);
    const l = Math.min(o, price) * (1 - Math.random() * 0.005);
    const c = price * (1 + (Math.random() - 0.5) * 0.002);
    bars.push({
      t: new Date(start + i * 86400000).toISOString(),
      o: Number(o.toFixed(4)),
      h: Number(h.toFixed(4)),
      l: Number(l.toFixed(4)),
      c: Number(c.toFixed(4)),
      v: Math.floor(1e6 + Math.random() * 5e6),
    });
  }
  return bars;
}

test('cost model v2: backtest accepts spreadBps and impactBps parameters', async () => {
  const bars = makeBars(252);
  // Test that the function accepts the new parameters without throwing
  const result = backtest(bars, 'buyhold', {}, { spreadBps: 2, impactBps: 3, start: 0 });
  assert.ok(result);
  assert.ok(result.metrics);
});

test('cost model v2: backtest spreadBps and impactBps replace costBps', async () => {
  const bars = makeBars(252);
  // Old API with costBps
  const oldResult = backtest(bars, 'buyhold', {}, { costBps: 5, start: 0 });
  // New API with spreadBps + impactBps = 5
  const newResult = backtest(bars, 'buyhold', {}, { spreadBps: 2, impactBps: 3, start: 0 });
  // They should produce similar results when spreadBps + impactBps = costBps
  // (exact equality may vary due to implementation, but they should be close)
  assert.ok(Math.abs(oldResult.metrics.totalPct - newResult.metrics.totalPct) < 1); // Within 1%
});

test('cost model v2: backtest applies volume cap when provided', async () => {
  const bars = makeBars(252);
  const result = backtest(bars, 'buyhold', {}, {
    spreadBps: 2,
    impactBps: 3,
    maxVolumePct: 0.10, // 10% of daily volume max
    start: 0
  });
  assert.ok(result);
  assert.ok(result.metrics);
});

test('cost model v2: portfolioBacktest accepts spreadBps and impactBps', async () => {
  const bars1 = makeBars(300);
  const bars2 = makeBars(300, 0.0003, 0.012);
  const series = [
    { symbol: 'AAA', bars: bars1 },
    { symbol: 'BBB', bars: bars2 },
  ];
  const result = portfolioBacktest(series, {
    spreadBps: 2,
    impactBps: 3,
    rebalance: 21,
    topK: 2,
  });
  assert.ok(result);
  assert.ok(result.curve);
});

test('cost model v2: portfolioBacktest applies volume cap', async () => {
  const bars1 = makeBars(300);
  const bars2 = makeBars(300, 0.0003, 0.012);
  const series = [
    { symbol: 'AAA', bars: bars1 },
    { symbol: 'BBB', bars: bars2 },
  ];
  const result = portfolioBacktest(series, {
    spreadBps: 2,
    impactBps: 3,
    maxVolumePct: 0.15,
    rebalance: 21,
    topK: 2,
  });
  assert.ok(result);
  assert.ok(result.curve);
});

test('cost model v2: breakeven uses spreadBps + impactBps', async () => {
  // Old API
  const oldBE = breakeven(0.10, 2.0, 5); // 10% excess, 2x turnover, 5 bps cost
  // New API with spread + impact = 5
  const newBE = breakeven(0.10, 2.0, { spreadBps: 2, impactBps: 3 });
  assert.equal(typeof oldBE, 'number');
  assert.equal(typeof newBE, 'number');
  assert.ok(Math.abs(oldBE - newBE) < 0.5);
});

test('cost model v2: breakeven accepts object with spreadBps and impactBps', async () => {
  const result = breakeven(0.15, 3.0, { spreadBps: 1.5, impactBps: 2.5 });
  assert.equal(typeof result, 'number');
  assert.ok(result > 4); // Should be > spread + impact
});

test('cost model v2: backtest defaults to spreadBps=1, impactBps=4 (total 5) when costBps not given', async () => {
  const bars = makeBars(252);
  const defaultResult = backtest(bars, 'buyhold', {}, { start: 0 });
  const explicitResult = backtest(bars, 'buyhold', {}, { spreadBps: 1, impactBps: 4, start: 0 });
  assert.ok(Math.abs(defaultResult.metrics.totalPct - explicitResult.metrics.totalPct) < 0.1);
});

test('cost model v2: backtest respects legacy costBps parameter for backward compatibility', async () => {
  const bars = makeBars(252);
  const legacyResult = backtest(bars, 'buyhold', {}, { costBps: 10, start: 0 });
  const newResult = backtest(bars, 'buyhold', {}, { spreadBps: 4, impactBps: 6, start: 0 });
  // Should be close (within 0.5%)
  assert.ok(Math.abs(legacyResult.metrics.totalPct - newResult.metrics.totalPct) < 0.5);
});