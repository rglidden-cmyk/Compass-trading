import test from 'node:test';
import assert from 'node:assert/strict';
import { alignSeries, portfolioBacktest, riskParity, minVariance, projectCapped, applyCaps, covariance, correlationMatrix, SELECTIONS, WEIGHTINGS } from '../portfolio.js';
import { evaluatePortfolio, yearly, alignCurve } from '../evaluate.js';
import { BENCHMARKS, UNIVERSES, benchmarkWarnings } from '../benchmarks.js';
import { demoBars } from '../api/_lib.js';

const NOW = Date.parse('2026-11-30T21:00:00Z');
const uni = (syms, n = 1200) => syms.map((s) => ({ s, bars: demoBars(s, '1Day', n, NOW) }));

test('weights: projection, caps and sector caps always satisfy their constraints', () => {
  for (const v of [[0.9, 0.05, 0.05], [3, -1, 0.2, 0.1], [0.25, 0.25, 0.25, 0.25]]) {
    const w = projectCapped(v, 0.4);
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9 && w.every((x) => x >= 0 && x <= 0.4 + 1e-9));
  }
  const c = applyCaps([0.6, 0.3, 0.1], ['A', 'B', 'C'], 0.4, 1);
  assert.ok(c.every((x) => x <= 0.4 + 1e-12) && Math.abs(c.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  const sec = applyCaps([0.25, 0.25, 0.25, 0.25], ['AAPL', 'MSFT', 'NVDA', 'XOM'], 1, 0.5);
  assert.ok(sec[0] + sec[1] + sec[2] <= 0.5 + 1e-9, 'technology capped at 50%');
  const all = applyCaps([0.5, 0.5], ['AAPL', 'MSFT'], 1, 0.3);
  assert.ok(all.reduce((a, b) => a + b, 0) <= 0.3 + 1e-9, 'excess with nowhere to go stays in cash');
  assert.deepEqual(applyCaps([0.5, 0.5], ['SPY', 'EEM'], 1, 0.6).map((x) => +x.toFixed(9)), [0.5, 0.5], 'broad funds are not one sector');
});

test('risk parity equalises risk contributions; minimum variance prefers the calm asset within its cap', () => {
  const cov = [[0.04, 0.006, 0], [0.006, 0.01, 0], [0, 0, 0.0025]];
  const w = riskParity(cov);
  const m = cov.map((row) => row.reduce((a, v, j) => a + v * w[j], 0));
  const rc = w.map((x, i) => x * m[i]);
  assert.ok(Math.max(...rc) / Math.min(...rc) < 1.01);
  const mv = minVariance(cov, 0.6);
  assert.ok(mv[2] > mv[1] && mv[1] > mv[0] && mv[2] <= 0.6 + 1e-9);
});

test('alignment never invents prices; a gap is untradable and counted', () => {
  const a = demoBars('ALA', '1Day', 50, NOW), b = demoBars('ALB', '1Day', 50, NOW).filter((_, i) => i !== 20);
  const A = alignSeries([{ s: 'A', bars: a }, { s: 'B', bars: b }]);
  assert.equal(A.close[1][20], null);
  assert.equal(A.mark[1][20], A.close[1][19], 'valuation carries the last close');
  assert.equal(A.gaps.B, undefined);
  assert.equal(A.gaps[1], 1);
});

test('portfolio backtest: no look-ahead, costs hurt, every rule and weighting runs with sane output', () => {
  const s = uni(['XLK', 'XLF', 'XLE', 'XLV', 'XLU']);
  for (const select of Object.keys(SELECTIONS)) for (const weighting of Object.keys(WEIGHTINGS)) {
    const r = portfolioBacktest(s, { select, weighting, topK: 3 });
    assert.ok(r.curve.every((v) => Number.isFinite(v) && v > 0), `${select}/${weighting}`);
    for (const rb of r.rebalances) assert.ok(Object.values(rb.weights).reduce((a, b) => a + b, 0) <= 1 + 1e-9);
    assert.ok(r.exposure.every((x) => x >= -1e-9 && x <= 1 + 1e-9));
  }
  const base = portfolioBacktest(s, { select: 'momentum', topK: 2 });
  const changed = s.map((x) => ({ s: x.s, bars: x.bars.map((b, i) => (i > 900 ? { ...b, o: b.o * 2, h: b.h * 2, l: b.l * 2, c: b.c * 2 } : b)) }));
  assert.deepEqual(portfolioBacktest(changed, { select: 'momentum', topK: 2 }).curve.slice(0, 900), base.curve.slice(0, 900));
  const free = portfolioBacktest(s, { select: 'momentum', topK: 2, costBps: 0 });
  assert.ok(free.curve.at(-1) > base.curve.at(-1) && base.costPaid > 0 && free.costPaid === 0);
  assert.deepEqual(portfolioBacktest(s, { select: 'momentum', topK: 2 }), base, 'reproducible');
  assert.throws(() => portfolioBacktest(uni(['A', 'B'], 100), { select: 'momentum' }), /Not enough/);
});

test('portfolio evaluation, calendar years and benchmark alignment', () => {
  const s = uni(['XLK', 'XLF', 'XLE', 'XLV'], 1500);
  const p = portfolioBacktest(s, { select: 'trend' });
  const spy = portfolioBacktest(uni(['SPY'], 1500), { select: 'all', rebalance: 1e9, maxWeight: 1, maxSector: 1 });
  const bench = alignCurve(spy.dates, spy.curve, p.dates, p.start);
  assert.equal(bench[p.start], 10000);
  const e = evaluatePortfolio(p, bench);
  assert.ok(['insufficient', 'under', 'competitive', 'promising', 'robust'].includes(e.evidence.key));
  assert.ok(e.years.length >= 5 && e.years.filter((y) => y.complete).every((y) => Number.isFinite(y.ret)));
  const ys = yearly(['2024-12-30', '2024-12-31', '2025-01-02', '2025-01-03'], [100, 110, 121, 121], [100, 100, 100, 110]);
  assert.ok(Math.abs(ys[0].ret - 0.1) < 1e-12 && Math.abs(ys[1].ret - 0.1) < 1e-12 && Math.abs(ys[1].bench - 0.1) < 1e-12);
  const A = alignSeries(s);
  const C = correlationMatrix(A);
  C.forEach((row, i) => { assert.ok(Math.abs(row[i] - 1) < 1e-9); row.forEach((v, j) => assert.ok(Math.abs(v - C[j][i]) < 1e-12 && v <= 1 + 1e-9)); });
  assert.equal(covariance(A.mark, [0, 1], A.dates.length - 1, 63).length, 2);
});

test('benchmark library is labelled as proxies and warns about pre-inception and simulated history', () => {
  assert.ok(BENCHMARKS.find((b) => b.sym === 'SPY').primary);
  assert.ok(BENCHMARKS.every((b) => b.sym && b.index && b.since > 1990));
  const w = benchmarkWarnings('URTH', 2008, true);
  assert.ok(w.some((x) => /simulated/.test(x)) && w.some((x) => /launched around 2012/.test(x)) && w.some((x) => /proxy/.test(x)));
  assert.ok(Object.values(UNIVERSES).every((u) => u.syms.length >= 9));
});
