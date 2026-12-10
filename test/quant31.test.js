import test from 'node:test';
import assert from 'node:assert/strict';
import { quantModel } from '../quant.js';
import { quantModel31, capAndRenormalise, clusterRules } from '../quant31.js';
import { backtest } from '../strategies.js';
import { randomWalk, trending, regimeSwitch } from './helpers/synthetic.js';

const V3_EQUIV = { weights: 'mv', refit: 21, ruleCosts: false, maxRuleWeight: 1, fdmFrom: 'returns', volFloorPct: null, floor: 0, offset: 0 };

test('v3.1 with v3 settings equals v3 exactly', () => {
  for (const seed of [1, 2, 3]) {
    const bars = randomWalk(1400, { seed });
    const a = quantModel(bars, { window: 252, volTarget: 0.2 });
    const b = quantModel31(bars, { window: 252, volTarget: 0.2, ...V3_EQUIV });
    assert.deepEqual(b.target, a.target);
  }
});

test('no look-ahead for every option', () => {
  const bars = randomWalk(1300, { seed: 9 });
  const opts = { weights: 'handcrafted', refit: 252, ruleCosts: true, maxRuleWeight: 0.25, fdmFrom: 'forecasts', volFloorPct: 0.05, floor: 0.3, offset: 3 };
  const full = quantModel31(bars, opts);
  for (const k of [500, 800, 1100]) {
    const part = quantModel31(bars.slice(0, k), opts);
    for (let i = 0; i < k; i++) assert.equal(part.target[i], full.target[i], `i=${i} k=${k}`);
  }
});

test('capAndRenormalise: sums to 1, respects the cap, handles impossible caps', () => {
  const w = capAndRenormalise([0.7, 0.2, 0.1], 0.4);
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(w.every((x) => x <= 0.4 + 1e-9));
  const eq = capAndRenormalise([0.9, 0.1], 0.3); // 2 × 0.3 < 1 → equal
  assert.deepEqual(eq.map((x) => +x.toFixed(6)), [0.5, 0.5]);
});

test('clusterRules groups near-duplicates', () => {
  const C = [[1, 0.95, 0.1], [0.95, 1, 0.1], [0.1, 0.1, 1]];
  const cl = clusterRules(C, 0.7).map((g) => g.sort()).sort((a, b) => a.length - b.length);
  assert.deepEqual(cl, [[2], [0, 1]]);
});

test('handcrafted weights sum to 1 and are capped', () => {
  const m = quantModel31(randomWalk(1500, { seed: 4 }), { weights: 'handcrafted', refit: 252, maxRuleWeight: 0.25 });
  const w = m.weightsAt.findLast((x) => x);
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(w.every((x) => x <= 0.25 + 1e-9));
});

test('rule costs reduce turnover-heavy weight', () => {
  const bars = randomWalk(1500, { seed: 6 });
  const a = quantModel31(bars, { ruleCosts: false });
  const b = quantModel31(bars, { ruleCosts: true, costPerSide: 0.002 });
  const idx = a.names.indexOf('Reversal 5');
  const wa = a.weightsAt.at(-1)[idx], wb = b.weightsAt.at(-1)[idx];
  assert.ok(wb <= wa + 1e-12, `reversal weight ${wb} should not exceed ${wa}`);
});

test('floor raises exposure only when the forecast is positive', () => {
  const bars = trending(1500);
  const a = quantModel31(bars, { floor: 0 }), b = quantModel31(bars, { floor: 0.5 });
  for (let i = 0; i < bars.length; i++) {
    if (a.target[i] == null) continue;
    if (a.combined[i] <= 0) assert.equal(b.target[i], a.target[i]);
    else assert.ok(b.target[i] >= a.target[i] - 1e-12);
  }
});

test('mechanism: profits on a clean trend, no invented edge on a driftless walk', () => {
  const t = backtest(trending(2500), 'quantEnsemble31', {}, { costBps: 5 });
  assert.ok(t.metrics.sharpe > 0.3);
  const s = [11, 12, 13, 14, 15].map((seed) => backtest(randomWalk(2500, { seed, drift: 0 }), 'quantEnsemble31', {}, { costBps: 5 }).metrics.sharpe);
  assert.ok(s.reduce((a, b) => a + b, 0) / s.length < 0.3);
});

test('regime switch: the drawdown is smaller than buy-and-hold', () => {
  const bars = regimeSwitch(1500);
  const r = backtest(bars, 'quantEnsemble31', {}, { costBps: 5 });
  assert.ok(r.metrics.maxDDPct < r.bhMetrics.maxDDPct);
});

test('exclude: dropping rules by name prefix removes them from the blend', async () => {
  const { quantModel31 } = await import('../quant31.js');
  const { trending } = await import('./helpers/synthetic.js');
  const bars = trending(900, { seed: 3 });
  const all = quantModel31(bars), slow = quantModel31(bars, { exclude: ['EWMAC 8/', 'Breakout 20', 'Reversal'] });
  assert.ok(slow.names.length === all.names.length - 3, `${slow.names}`);
  assert.ok(!slow.names.some((n) => n.startsWith('Reversal')));
});

test('Kalman trend: positive in an uptrend, negative in a downtrend, and causal', async () => {
  const { kalmanTrend, quantModel31 } = await import('../quant31.js');
  const up = Array.from({ length: 400 }, (_, i) => 100 * Math.exp(0.002 * i + 0.01 * Math.sin(i)));
  const down = up.map((_, i) => 100 * Math.exp(-0.002 * i + 0.01 * Math.sin(i)));
  assert.ok(kalmanTrend(up).at(-1) > 0 && kalmanTrend(down).at(-1) < 0);
  const full = kalmanTrend(up), pre = kalmanTrend(up.slice(0, 250));
  for (let i = 0; i < 250; i++) assert.equal(pre[i], full[i]);
  const { trending } = await import('./helpers/synthetic.js');
  const m = quantModel31(trending(900, { seed: 3 }), { kalman: true });
  assert.ok(m.names.includes('Kalman trend'));
});

test('linear trend: sign follows the drift, bounded, causal', async () => {
  const { linearTrend } = await import('../quant31.js');
  const up = Array.from({ length: 400 }, (_, i) => 100 * Math.exp(0.001 * i + 0.02 * Math.sin(i / 3)));
  const dn = up.map((_, i) => 100 * Math.exp(-0.001 * i + 0.02 * Math.sin(i / 3)));
  assert.ok(linearTrend(up).at(-1) > 0 && linearTrend(dn).at(-1) < 0);
  assert.ok(linearTrend(up).every((x) => x == null || Math.abs(x) <= 10));
  const pre = linearTrend(up.slice(0, 300)), full = linearTrend(up);
  for (let i = 0; i < 300; i++) assert.equal(pre[i], full[i]);
});

test('Yang-Zhang volatility: close to the true volatility of simulated prices, and causal', async () => {
  const { yangZhangVol } = await import('../quant31.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const g = lcg(13), sd = 0.01, bars = []; let c = 100;
  for (let i = 0; i < 1500; i++) {
    const o = c * Math.exp(0.3 * sd * gauss(g)); // overnight gap
    let h = o, l = o, x = o; for (let k = 0; k < 400; k++) { x *= Math.exp((0.95 * sd / Math.sqrt(400)) * gauss(g)); h = Math.max(h, x); l = Math.min(l, x); } // fine steps: coarse paths understate the range
    bars.push({ t: '', o, h, l, c: x }); c = x;
  }
  const v = yangZhangVol(bars).filter((x) => x != null);
  const avg = v.reduce((a, b) => a + b, 0) / v.length, truth = Math.sqrt(0.09 + 0.9025) * sd * Math.sqrt(252);
  assert.ok(Math.abs(avg / truth - 1) < 0.15, `${avg} vs ${truth}`);
  const pre = yangZhangVol(bars.slice(0, 800)), full = yangZhangVol(bars);
  for (let i = 0; i < 800; i++) assert.equal(pre[i], full[i]);
});

// Experiment A-005: equal rule weights, nothing fitted. These checks run before the study touches real data.
test("equal weights: every rule with a forecast gets the same share at every refit, and nothing else", () => {
  for (const seed of [3, 11]) {
    const m = quantModel31(randomWalk(1600, { seed }), { weights: 'equal' });
    let refits = 0, partial = 0;
    for (let i = 0; i < m.weightsAt.length; i++) {
      const w = m.weightsAt[i];
      if (!w || (i % 21 !== 0 && m.weightsAt[i - 1])) continue; // refit bars only (and the first)
      refits++;
      const on = m.forecasts.map((fk) => fk[i] != null), k = on.filter(Boolean).length;
      if (k < on.length) partial++;
      w.forEach((x, j) => assert.equal(x, on[j] ? 1 / k : 0, `seed ${seed} bar ${i} rule ${j}`));
      if (k) assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-12);
    }
    assert.ok(refits > 50, `${refits} refits`);
    assert.ok(partial > 0, 'some early refits have rules still warming up');
  }
});

test("equal weights: the diversification multiplier is the champion's formula for those weights", () => {
  const bars = randomWalk(1400, { seed: 8 });
  const m = quantModel31(bars, { weights: 'equal' });
  const c = bars.map((b) => b.c), r = c.map((x, i) => (i > 0 ? x / c[i - 1] - 1 : 0));
  for (const i of [693, 903, 1281]) { // refit bars (multiples of 21) late enough for every rule
    assert.equal(i % 21, 0);
    const first = i - 252 + 1;
    const R = m.forecasts.map((fk) => { const xs = []; for (let t = first; t <= i; t++) xs.push((fk[t - 1] == null ? 0 : fk[t - 1] / 10) * r[t]); return xs; });
    const mu = R.map((xs) => xs.reduce((a, b) => a + b, 0) / xs.length);
    const cv = (a, b) => R[a].reduce((s, x, t) => s + (x - mu[a]) * (R[b][t] - mu[b]), 0);
    const w = m.weightsAt[i];
    let q = 0;
    for (let a = 0; a < w.length; a++) for (let b = 0; b < w.length; b++) q += w[a] * w[b] * cv(a, b) / Math.sqrt(cv(a, a) * cv(b, b));
    assert.ok(Math.abs(m.fdmAt[i] - Math.min(2.5, 1 / Math.sqrt(q))) < 1e-9, `bar ${i}: ${m.fdmAt[i]} vs ${1 / Math.sqrt(q)}`);
    assert.ok(m.fdmAt[i] > 1, 'ten imperfectly correlated rules diversify');
  }
});

test('equal weights: no look-ahead, and a different blend from the fitted weights', () => {
  const bars = trending(1500, { seed: 5 });
  const full = quantModel31(bars, { weights: 'equal' });
  for (const k of [600, 1000]) {
    const part = quantModel31(bars.slice(0, k), { weights: 'equal' });
    for (let i = 0; i < k; i++) assert.equal(part.target[i], full.target[i], `i=${i} k=${k}`);
  }
  const mv = quantModel31(bars, {});
  assert.notDeepEqual(full.combined, mv.combined);
});
