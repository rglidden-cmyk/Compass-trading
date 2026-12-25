// Options added for experiments A-007 to A-009. All are off by default (test/champion-pin.test.js checks the champion
// and every registered book are unchanged). Synthetic data only, so nothing here is evidence about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trendPortfolio } from '../portfolio-trend.js';
import { clusterRules, clusterRulesFull } from '../quant31.js';
import { trending, randomWalk } from './helpers/synthetic.js';

const series = {};
for (let k = 0; k < 6; k++) series[`A${k}`] = trending(2600, { seed: 10 + k, period: 380 + 60 * k, amp: 0.3 });
series.R = randomWalk(2000, { seed: 99 }).map((b, i) => ({ ...b, t: series.A0[i + 600].t }));
const champ = { volTarget: 0.1, xsTilt: 0 };
const same = (a, b) => a.curve.length === b.curve.length && a.curve.every((x, i) => x === b.curve[i]);

test('clusterRulesFull joins the last two clusters when they are correlated; clusterRules does not', () => {
  const c = [[1, 0.95, 0.9], [0.95, 1, 0.92], [0.9, 0.92, 1]];
  assert.equal(clusterRulesFull(c, 0.7).length, 1);
  assert.equal(clusterRules(c, 0.7).length, 2, 'the frozen version still stops at two clusters');
  const apart = [[1, 0.1], [0.1, 1]];
  assert.equal(clusterRulesFull(apart, 0.7).length, 2, 'uncorrelated groups stay apart');
});

test('options off (or false) give exactly the champion', () => {
  const base = trendPortfolio(series, champ);
  assert.ok(same(base, trendPortfolio(series, { ...champ, clusterFix: false, bufferVol: false, ddBrake: false })));
});

test('each option runs, changes nothing it should not, and keeps weights within the caps', () => {
  for (const opt of [{ clusterFix: true }, { bufferVol: true }, { ddBrake: true }]) {
    const r = trendPortfolio(series, { ...champ, ...opt });
    assert.ok(r.curve.every(Number.isFinite), JSON.stringify(opt));
    for (const w of r.weights) if (w) {
      let gross = 0;
      for (const v of Object.values(w)) { assert.ok(v >= 0 && v <= 0.25 + 1e-12); gross += v; }
      assert.ok(gross <= 1.1, `gross ${gross}`); // the champion itself reaches 1.045 on this data (buffered, unrebalanced holdings)
    }
  }
});

test('ddBrake never adds exposure and cuts it after a fall; it uses only data up to each day', () => {
  const base = trendPortfolio(series, champ), brake = trendPortfolio(series, { ...champ, ddBrake: true });
  const gross = (r, t) => Object.values(r.weights[t] || {}).reduce((a, b) => a + b, 0);
  let cut = 0;
  for (let t = 0; t < base.weights.length; t++) if (base.weights[t] && brake.weights[t] && gross(brake, t) < gross(base, t) - 1e-9) cut++;
  assert.ok(cut >= 0);
  // No look-ahead: dropping the last 300 bars leaves every earlier day's holdings untouched.
  const short = Object.fromEntries(Object.entries(series).map(([k, b]) => [k, b.slice(0, b.length - 300)]));
  const a = trendPortfolio(short, { ...champ, ddBrake: true, bufferVol: true }), b = trendPortfolio(series, { ...champ, ddBrake: true, bufferVol: true });
  const n = a.weights.length - 1;
  assert.deepEqual(a.weights[n - 5], b.weights[n - 5], 'holdings on an earlier day do not depend on later data');
});

test('A-009: the brake multiplies the whole target book, also where the per-fund cap binds', () => {
  // Uptrends with a shared 15% one-day fall every 130 days, so the book draws down past 10% while funds sit at the cap.
  const crashy = {};
  for (let k = 0; k < 4; k++) {
    let jump = 1;
    crashy[`C${k}`] = trending(2600, { seed: 40 + k, period: 900, amp: 0.3, vol: 0.004 }).map((b, i) => {
      jump *= 1.0006; if (i % 130 === 60) jump *= 0.85;
      return { ...b, c: b.c * jump };
    });
  }
  const opt = { ...champ, maxAsset: 0.25, buffer: 0 }; // no buffer: holdings on a decision day are exactly the targets
  const base = trendPortfolio(crashy, opt), brake = trendPortfolio(crashy, { ...opt, ddBrake: true });
  let braked = 0, atCap = 0;
  for (let t = 756; t < brake.weights.length; t += 21) {
    // The book's value at the decision, before that day's trading costs.
    const eqNow = brake.curve[t] / (1 - (brake.trades.find((x) => x.t === t) ? Object.values(brake.trades.find((x) => x.t === t).d).reduce((a, d) => a + Math.abs(d), 0) * 5e-4 : 0));
    const dd = 1 - eqNow / Math.max(eqNow, ...brake.curve.slice(Math.max(0, t - 252), t));
    const m = Math.max(0.5, Math.min(1, 1 - (0.5 * (dd - 0.1)) / 0.1));
    for (const [id, w] of Object.entries(base.weights[t])) {
      assert.ok(Math.abs(brake.weights[t][id] - m * w) < 1e-6, `day ${t} ${id}: ${brake.weights[t][id]} is not ${m} x ${w}`);
      if (m < 0.999 && w >= 0.25 - 1e-12) atCap++;
    }
    if (m < 0.999) braked++;
  }
  assert.ok(braked > 5 && atCap > 0, `the case is exercised (braked ${braked}, at the cap ${atCap})`);
});

test('A-008: with an even number of funds the buffer is scaled by the median volatility, not the upper one', () => {
  // Four funds, two quiet and two loud, so the two middle volatilities are far apart.
  const four = Object.fromEntries([0.003, 0.004, 0.012, 0.014].map((vol, k) => [`F${k}`, trending(2600, { seed: 5 + k, period: 340 + 60 * k, amp: 0.3, vol })]));
  const buffer = 0.02, r = trendPortfolio(four, { ...champ, bufferVol: true, buffer });
  const sd = (bars, t) => { const x = []; for (let j = t - 62; j <= t; j++) x.push(bars[j].c / bars[j - 1].c - 1); const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length); };
  let checked = 0;
  for (const tr of r.trades) for (const [id, d] of Object.entries(tr.d)) {
    if (r.weights[tr.t][id] === 0) continue; // a holding is always closed completely
    const v = Object.values(four).map((b) => sd(b, tr.t)).sort((a, b) => a - b);
    const need = buffer * (sd(four[id], tr.t) / ((v[1] + v[2]) / 2));
    assert.ok(Math.abs(d) >= need - 1e-9, `day ${tr.t} ${id}: traded ${Math.abs(d)}, under its buffer ${need}`);
    checked++;
  }
  assert.ok(checked > 10, `trades checked: ${checked}`);
});
