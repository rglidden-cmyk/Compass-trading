import test from 'node:test';
import assert from 'node:assert/strict';
import { features, fitLogistic, predict, auc, scorecard, walkForward, trainPooled, explain, FEATURES, WARMUP } from '../learn.js';
import { demoBars } from '../api/_lib.js';
import { counsel } from '../counsel.js';
import { backtest, STRATEGIES } from '../strategies.js';

const NOW = Date.parse('2026-11-30T21:00:00Z');

test('features use only past bars and have one value per feature', () => {
  const bars = demoBars('FEAT', '1Day', 700, NOW);
  const a = features(bars);
  const b = features(bars.slice(0, 500));
  assert.equal(a[WARMUP - 1], null);
  assert.equal(a[WARMUP].length, FEATURES.length);
  for (let i = 0; i < 500; i++) assert.deepEqual(a[i], b[i], `bar ${i}`);
  assert.ok(a.filter(Boolean).every((r) => r.every(Number.isFinite)));
});

test('logistic regression learns a clear rule, and AUC is exact', () => {
  const X = [], y = [];
  for (let i = 0; i < 400; i++) { const x = (i % 40) / 40 - 0.5; X.push([x, (i * 7919 % 13) / 13]); y.push(x > 0 ? 1 : 0); }
  const m = fitLogistic(X, y, { iters: 500 });
  assert.ok(predict(m, [0.4, 0.5]) > 0.8 && predict(m, [-0.4, 0.5]) < 0.2);
  assert.ok(Math.abs(m.w[0]) > Math.abs(m.w[1]) * 3, 'the signal feature dominates the noise feature');
  assert.equal(auc([0.1, 0.2, 0.8, 0.9], [0, 0, 1, 1]), 1);
  assert.equal(auc([0.9, 0.8, 0.2, 0.1], [0, 0, 1, 1]), 0);
  assert.equal(auc([0.5, 0.5, 0.5, 0.5], [0, 1, 0, 1]), 0.5);
  const sc = scorecard(Array(30).fill(0.6), Array.from({ length: 30 }, (_, i) => (i % 3 ? 0.01 : -0.01)));
  assert.ok(Math.abs(sc.hitRate - 20 / 30) < 1e-9 && sc.confidentN === 30);
});

test('walk-forward: no look-ahead, every prediction is out of sample', () => {
  const bars = demoBars('WALK', '1Day', 900, NOW);
  const a = walkForward(bars);
  const changed = bars.map((b, i) => (i > 650 ? { ...b, o: b.o * 3, h: b.h * 3, l: b.l * 3, c: b.c * 3 } : b));
  const b = walkForward(changed);
  assert.deepEqual(a.prob.slice(0, 651), b.prob.slice(0, 651));
  assert.ok(a.refits >= 3 && a.start >= WARMUP + 252);
  assert.ok(a.prob.slice(a.start).every((p) => p > 0 && p < 1));
  assert.equal(walkForward(bars), a, 'cached per bars array');
  const ex = explain(a.model, features(bars).at(-1));
  assert.equal(ex.length, FEATURES.length);
  assert.ok(Math.abs(ex[0].push) >= Math.abs(ex.at(-1).push));
});

test('the ML strategies never trade before their model has data, and never peek ahead', () => {
  const bars = demoBars('MLX', '1Day', 1000, NOW);
  const first = walkForward(bars).prob.findIndex((p) => p != null);
  assert.ok(first > WARMUP + 252);
  for (const key of ['ml', 'superEnsemble']) {
    const r = backtest(bars, key);
    assert.ok(r.trades.length > 0 && r.trades[0].i > first, `${key} first trade ${r.trades[0]?.i} after first prediction ${first}`);
    assert.ok(STRATEGIES[key].warmup(STRATEGIES[key].params) >= first - 1, `${key} warm-up covers the model's start`);
  }
});

test('pooled training: time split with tuning, and the counsel reports ML skill', () => {
  const series = ['AAA', 'BBB', 'CCC', 'DDD'].map((symbol) => ({ symbol, bars: demoBars(symbol, '1Day', 1400, NOW) }));
  const m = trainPooled(series, { iters: 150, l2Grid: [0.05, 1] });
  assert.equal(m.trainedOn.length, 4);
  assert.equal(m.w.length, FEATURES.length);
  assert.ok(m.samples.fit > m.samples.validation && m.samples.test > 0);
  assert.ok(m.oos.auc > 0 && m.oos.auc < 1);
  assert.ok([0.05, 1].includes(m.l2));
  const r = counsel(series[0].bars, { model: { ...m, oos: { ...m.oos, auc: 0.6 } } });
  assert.ok(r.ml && r.ml.prob > 0 && r.ml.prob < 1);
  assert.equal(r.ml.source, 'pooled', 'a pooled model with more proven skill is preferred');
  assert.ok(r.factors.ml && Math.abs(r.factors.ml.score) <= 1);
  assert.ok(r.ensemble && r.ensemble.count >= 0 && r.ensemble.count <= 3);
  assert.ok(r.regime && ['trend', 'range'].includes(r.regime.regime));
  assert.ok(r.chart.length === 252 && r.chart.at(-1).s200 != null);
  assert.throws(() => trainPooled([{ symbol: 'X', bars: demoBars('X', '1Day', 300, NOW) }]), /Not enough history/);
});

test('boosted stumps learn a threshold the logistic model would blur, and walk-forward blends both', async () => {
  const { fitGBM, predictGBM, gbmImportance } = await import('../learn.js');
  const X = [], y = [];
  for (let i = 0; i < 1000; i++) { const a = (i * 7919 % 1000) / 1000, b = (i * 104729 % 997) / 997; X.push([a, b]); y.push(a > 0.8 ? 1 : 0); }
  const g = fitGBM(X, y);
  assert.ok(predictGBM(g, [0.9, 0.5]) > 0.9 && predictGBM(g, [0.5, 0.5]) < 0.1);
  assert.ok(g.gain[0] > g.gain[1] * 10);
  const imp = gbmImportance({ gain: [...g.gain, ...Array(10).fill(0)] });
  assert.equal(imp[0].key, 'vs50');
  const wf = walkForward(demoBars('BLEND', '1Day', 900, NOW));
  const t = wf.prob.length - 1;
  assert.ok(Math.abs(wf.probRaw[t] - (wf.probLin[t] + wf.probGbm[t]) / 2) < 1e-12);
  assert.ok(wf.prob[t] > 0 && wf.prob[t] < 1, 'calibrated probability');
  assert.ok(wf.linScorecard && wf.gbmScorecard);
});

test('worker jobs: counsel and optimize run off the main thread and survive structuredClone', async () => {
  const { runJob } = await import('../backtest.worker.js');
  const bars = demoBars('JOB', '1Day', 900, NOW);
  const c = runJob({ type: 'counsel', bars, opt: { account: 50000, riskPct: 1 } });
  assert.deepEqual(structuredClone(c), c);
  assert.ok(c.ml && c.ml.models.boosted && c.plan);
  const o = runJob({ type: 'optimize', bars, key: 'faber', opt: {} });
  assert.deepEqual(structuredClone(o), o);
});

test('Platt calibration only uses earlier scored predictions and keeps the ranking', async () => {
  const { fitPlatt, calibrate } = await import('../learn.js');
  assert.equal(fitPlatt([0.6, 0.4], [1, 0]), null, 'too few pairs');
  // Overconfident predictions: says 80% but is right only 60% of the time.
  const ps = [], ys = [];
  for (let i = 0; i < 400; i++) { const hi = i % 2 === 0; ps.push(hi ? 0.8 : 0.2); ys.push(hi ? (i % 10 < 6 ? 1 : 0) : (i % 10 < 4 ? 1 : 0)); }
  const cal = fitPlatt(ps, ys);
  assert.ok(cal && cal.a > 0);
  assert.ok(Math.abs(calibrate(cal, 0.8) - 0.6) < 0.05 && calibrate(cal, 0.8) > calibrate(cal, 0.2));
  const bars = demoBars('CALI', '1Day', 900, NOW);
  const a = walkForward(bars);
  const changed = bars.map((b, i) => (i > 700 ? { ...b, c: b.c * 2, o: b.o * 2, h: b.h * 2, l: b.l * 2 } : b));
  assert.deepEqual(walkForward(changed).prob.slice(0, 701), a.prob.slice(0, 701), 'calibration never peeks ahead');
});

test('the counsel score replays as a strategy with no look-ahead, and the counsel reports its track record', async () => {
  const { counselSeries } = await import('../strategies.js');
  const bars = demoBars('TRACK', '1Day', 1000, NOW);
  const a = counselSeries(bars, { h: 20 }).score;
  const changed = bars.map((b, i) => (i > 800 ? { ...b, c: b.c * 2, o: b.o * 2, h: b.h * 2, l: b.l * 2 } : b));
  assert.deepEqual(counselSeries(changed, { h: 20 }).score.slice(0, 801), a.slice(0, 801));
  assert.ok(a.filter((x) => x != null).every((x) => x >= -100 && x <= 100));
  const r = counsel(bars, { account: 100000 });
  assert.ok(r.track && r.track.outSample.strat && typeof r.track.long === 'boolean');
  assert.ok(!r.poll.rows.some((x) => x.key === 'counselScore'), 'the counsel never polls itself');
  assert.ok(r.plan.volScale > 0 && r.plan.volScale <= 1);
});

test('scan job ranks a list with the full counsel and flags missing data', async () => {
  const { runJob } = await import('../backtest.worker.js');
  const list = ['AAA', 'BBB', 'CCC'].map((s) => ({ s, bars: demoBars(s, '1Day', 900, NOW) }));
  const rows = runJob({ type: 'scan', list: [...list, { s: 'ZZZ', err: true }], opt: { account: 100000 } });
  assert.equal(rows.length, 4);
  assert.ok(rows.at(-1).err);
  for (const r of rows.slice(0, 3)) {
    assert.ok(r.score >= -100 && r.score <= 100 && r.stance.label && r.chart.length === 63);
    assert.ok(r.factors.trend != null && r.mlProb > 0 && r.mlProb < 1);
  }
  assert.deepEqual(structuredClone(rows), rows);
  const { parseCommand } = await import('../core.js');
  assert.equal(parseCommand('scan').code, 'SCAN');
  assert.equal(parseCommand('rank my watchlist').code, 'SCAN');
});

test('purged k-fold: test blocks are contiguous, and no training label window touches a test block', async () => {
  const { purgedKFold } = await import('../learn.js');
  const times = Array.from({ length: 500 }, (_, i) => i).flatMap((t) => [t, t]); // two stocks per day
  const folds = purgedKFold(times, 5, 20, 10);
  assert.equal(folds.length, 5);
  assert.equal(folds.reduce((a, f) => a + f.test.length, 0), times.length, 'every sample is tested once');
  for (const f of folds) {
    for (const i of f.train) {
      const t = times[i];
      assert.ok(t + 20 < f.from || t > f.to + 10, `train sample at ${t} leaks into fold ${f.from}-${f.to}`);
    }
  }
});

test('classification metrics: confusion counts, log loss, PR-AUC and calibration bins', async () => {
  const { classification } = await import('../learn.js');
  const c = classification([0.9, 0.8, 0.3, 0.2, 0.7, 0.1], [1, 1, 1, 0, 0, 0]);
  assert.ok(Math.abs(c.accuracy - 4 / 6) < 1e-12 && Math.abs(c.precision - 2 / 3) < 1e-12 && Math.abs(c.recall - 2 / 3) < 1e-12);
  assert.ok(Math.abs(c.f1 - 2 / 3) < 1e-12);
  assert.ok(Math.abs(c.prAuc - (1 + 1 + 3 / 4) / 3) < 1e-12);
  assert.ok(Math.abs(classification([0.5, 0.5], [1, 0]).logLoss - Math.log(2)) < 1e-12);
  assert.equal(c.calibration.length, 10);
  assert.equal(c.calibration[9].n, 1);
});
