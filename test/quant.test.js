import test from 'node:test';
import assert from 'node:assert/strict';
import { quantModel, scaleForecasts, combineWeights, solve, ewmaVol, rawForecasts } from '../quant.js';
import { STRATEGIES, backtest, targetBacktest, FORMULAS, NOT_OPTIMIZABLE } from '../strategies.js';
import { demoBars } from '../api/_lib.js';
import { COUNSEL_STRATEGIES } from '../counsel.js';

const series = (fn, n = 900) => Array.from({ length: n }, (_, i) => { const c = fn(i); return { t: new Date(Date.UTC(2015, 0, 1) + i * 86400000).toISOString().slice(0, 10), o: c, h: c * 1.004, l: c * 0.996, c, v: 1e6 }; });

test('forecast scaling: mean |forecast| converges to 10 using only past values, capped at ±20', () => {
  const raw = [Array.from({ length: 1000 }, (_, i) => Math.sin(i / 9) * 3)];
  const f = scaleForecasts(raw)[0];
  assert.equal(f[100], null, 'needs 250 observations');
  const tail = f.slice(500).filter((x) => x != null);
  const m = tail.reduce((a, x) => a + Math.abs(x), 0) / tail.length;
  assert.ok(Math.abs(m - 10) < 1, `mean |f| ${m}`);
  assert.ok(tail.every((x) => Math.abs(x) <= 20));
  // scaling at i uses only values up to i
  const f2 = scaleForecasts([raw[0].slice(0, 600)])[0];
  for (let i = 0; i < 600; i++) assert.equal(f2[i], f[i]);
});

test('combination: mean-variance picks rules with an edge, splits look-alikes, FDM rewards diversification', () => {
  const rnd = (s) => { let x = s; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 2 ** 32 - 0.5; }; };
  const a = rnd(1), b = rnd(2), c = rnd(3);
  const T = 500;
  const good = Array.from({ length: T }, () => 0.001 + 0.01 * a());
  const bad = Array.from({ length: T }, () => -0.001 + 0.01 * b());
  const indep = Array.from({ length: T }, () => 0.001 + 0.01 * c());
  const r1 = combineWeights([good, bad]);
  assert.ok(r1.w[0] > 0.99 && r1.w[1] === 0, `weights ${r1.w}`);
  const r2 = combineWeights([good, good.map((x) => x)]);
  assert.ok(Math.abs(r2.w[0] - 0.5) < 1e-6, 'identical rules share the weight');
  assert.ok(Math.abs(r2.fdm - 1) < 1e-6, 'no diversification benefit from a copy');
  const r3 = combineWeights([good, indep]);
  assert.ok(r3.fdm > 1.3 && r3.fdm <= 2.5, `FDM ${r3.fdm} for near-independent rules`);
  const none = combineWeights([bad, bad.map((x) => x - 0.0005)]);
  assert.deepEqual(none.w, [0, 0], 'no edge -> no weight (abstain)');
  assert.deepEqual(solve([[2, 0], [0, 4]], [2, 4]), [1, 1]);
});

test('Quant Ensemble: no look-ahead in forecasts, weights or targets', () => {
  const bars = demoBars('QNT', '1Day', 1400);
  const full = quantModel(bars, { window: 300 });
  const part = quantModel(bars.slice(0, 1100), { window: 300 });
  let checked = 0;
  for (let i = 0; i < 1100; i++) {
    if (part.target[i] == null) { assert.equal(full.target[i], null); continue; }
    assert.ok(Math.abs(part.target[i] - full.target[i]) < 1e-12, `target differs at ${i}`);
    assert.ok(Math.abs(part.combined[i] - full.combined[i]) < 1e-12, `forecast differs at ${i}`);
    checked++;
  }
  assert.ok(checked > 200, `checked ${checked}`);
  assert.equal(rawForecasts(bars).names.length, 10);
  assert.equal(rawForecasts(bars, { ml: true }).names.length, 11);
});

test('Quant Ensemble: positions are in [0, 1], go long in a clean uptrend, stay flat in a downtrend, scale down with volatility', () => {
  const up = series((i) => 100 * Math.exp(0.0008 * i + 0.02 * Math.sin(i / 11)), 1100);
  const down = series((i) => 100 * Math.exp(-0.0008 * i + 0.02 * Math.sin(i / 11)), 1100);
  const mu = quantModel(up, { window: 300 }), md = quantModel(down, { window: 300 });
  const last = up.length - 1;
  assert.ok(mu.target.every((x) => x == null || (x >= 0 && x <= 1)));
  assert.ok(mu.target[last] > 0.3, `uptrend target ${mu.target[last]}`);
  assert.ok((md.target[last] ?? 0) < 0.05, `downtrend target ${md.target[last]}`);
  const v = ewmaVol(up.map((b) => b.c));
  assert.ok(v[last] > 0);
  const lo = quantModel(up, { window: 300, volTarget: 0.005 }).target[last];
  assert.ok(lo < mu.target[last], 'lower volatility target -> smaller position');
});

test('continuous backtest: holds partial positions, charges costs on traded amounts, buffer cuts turnover', () => {
  const bars = series((i) => 100 * (1 + 0.001 * i), 400);
  const strat = { target: () => 0.5, explain: () => 'half' };
  const r = targetBacktest(bars, 'half', strat, {}, { buffer: 10 }, 10, 0);
  // Bought 50% at the open of bar 10 and kept it: final = 5000 cash + 50% grown with the price.
  const expected = 5000 + 5000 * (bars.at(-1).c / bars[10].o);
  assert.ok(Math.abs(r.curve.at(-1) - expected) < 1e-6, `${r.curve.at(-1)} vs ${expected}`);
  assert.ok(r.metrics.exposurePct > 50 && r.metrics.exposurePct < 56, 'weight drifts up as the held half grows; no rebalancing inside the buffer');
  assert.equal(r.trades.length, 1);
  const withCost = targetBacktest(bars, 'half', strat, {}, { buffer: 10 }, 10, 0.001);
  assert.ok(withCost.curve.at(-1) < r.curve.at(-1));
  const qb = demoBars('TURN', '1Day', 1400);
  const tight = backtest(qb, 'quantEnsemble', { buffer: 1, window: 300 });
  const loose = backtest(qb, 'quantEnsemble', { buffer: 20, window: 300 });
  assert.ok(loose.metrics.turnoverPerYear < tight.metrics.turnoverPerYear, `${loose.metrics.turnoverPerYear} vs ${tight.metrics.turnoverPerYear}`);
  assert.equal(tight.continuous, true);
  assert.ok(tight.trades.every((t) => t.weightTo >= 0 && t.weightTo <= 1));
  const rough = backtest(qb, 'quantEnsemble', { buffer: 10, window: 300, smooth: 1 });
  const smooth = backtest(qb, 'quantEnsemble', { buffer: 10, window: 300, smooth: 10 });
  assert.ok(smooth.metrics.turnoverPerYear < rough.metrics.turnoverPerYear, `smoothing should cut turnover: ${smooth.metrics.turnoverPerYear} vs ${rough.metrics.turnoverPerYear}`);
  assert.match(FORMULAS.quantEnsemble, /FDM/);
  assert.ok(NOT_OPTIMIZABLE.has('quantEnsemble'));
  assert.ok(!COUNSEL_STRATEGIES.includes('quantEnsemble'), 'meta-strategy kept out of the counsel poll');
  assert.ok(STRATEGIES.quantEnsemble.target);
});
