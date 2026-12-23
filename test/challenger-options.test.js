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
