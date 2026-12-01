// Compass machine learning: a walk-forward logistic model of "will this stock be higher in h trading days?".
// Pure: no DOM. Shared by the counsel, the ML strategies, the training script and the tests.
//
// The one rule that makes it honest: a prediction for bar t only ever uses a model fitted on samples whose
// outcome was already known at t (sample i needs bar i + h, so i + h <= t). Features at bar i use bars <= i.
import { sma, rsi } from './core.js';
import { ema, atr, adx, realizedVol } from './strategies.js';

export const FEATURES = [
  ['vs50', 'Price vs 50-day average'],
  ['vs200', 'Price vs 200-day average'],
  ['ma50v200', '50-day vs 200-day average'],
  ['mom12_1', '12-1 month momentum'],
  ['ret1m', '1-month return'],
  ['ret5d', '5-day return'],
  ['rsi14', 'RSI(14)'],
  ['macd', 'MACD histogram'],
  ['vol20', '20-day volatility'],
  ['volRatio', 'Volatility vs its yearly norm'],
  ['adx', 'ADX trend strength'],
  ['offHigh', 'Distance from 52-week high'],
];
export const WARMUP = 253;

/** Feature rows for every bar (null during warm-up). Each row uses bars up to and including its own bar only. */
export function features(bars) {
  const c = bars.map((b) => b.c);
  const s50 = sma(c, 50), s200 = sma(c, 200), r14 = rsi(c, 14);
  const e12 = ema(c, 12), e26 = ema(c, 26);
  const m = c.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null));
  const sig = ema(m.map((v) => v ?? 0), 9);
  const v20 = realizedVol(c, 20), v252 = realizedVol(c, 252);
  const ad = adx(bars, 14).adx;
  const out = new Array(c.length).fill(null);
  let hi = -Infinity;
  const hiQ = []; // monotonic queue for the rolling 252-day high
  for (let i = 0; i < c.length; i++) {
    while (hiQ.length && c[hiQ.at(-1)] <= c[i]) hiQ.pop();
    hiQ.push(i);
    if (hiQ[0] <= i - 252) hiQ.shift();
    hi = c[hiQ[0]];
    if (i < WARMUP || s200[i] == null || v252[i] == null || !(v252[i] > 0) || ad[i] == null || r14[i] == null || m[i] == null) continue;
    out[i] = [
      c[i] / s50[i] - 1,
      c[i] / s200[i] - 1,
      s50[i] / s200[i] - 1,
      c[i - 21] / c[i - 252] - 1,
      c[i] / c[i - 21] - 1,
      c[i] / c[i - 5] - 1,
      r14[i] / 100 - 0.5,
      (m[i] - sig[i]) / c[i] * 100,
      v20[i],
      v20[i] / v252[i] - 1,
      ad[i] / 100,
      c[i] / hi - 1,
    ];
  }
  return out;
}

/** Forward return over h bars from bar i, or null when it isn't known yet. */
export const forward = (c, i, h) => (i + h < c.length ? c[i + h] / c[i] - 1 : null);

const sigmoid = (z) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

/**
 * L2-regularised logistic regression by full-batch gradient descent on standardised features.
 * X: rows of numbers, y: 0/1. Returns { w, b, mean, std } (weights are on standardised features).
 */
export function fitLogistic(X, y, opt = {}) {
  const { l2 = 0.05, iters = 300, lr = 0.5 } = opt;
  const n = X.length, d = X[0].length;
  const mean = new Array(d).fill(0), std = new Array(d).fill(0);
  for (const r of X) for (let j = 0; j < d; j++) mean[j] += r[j] / n;
  for (const r of X) for (let j = 0; j < d; j++) std[j] += (r[j] - mean[j]) ** 2 / n;
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j]) || 1;
  const Z = X.map((r) => r.map((v, j) => Math.max(-5, Math.min(5, (v - mean[j]) / std[j]))));
  const w = new Array(d).fill(0);
  const base = y.reduce((a, b) => a + b, 0) / n;
  let b = Math.log(Math.max(1e-6, base) / Math.max(1e-6, 1 - base));
  const g = new Array(d);
  for (let it = 0; it < iters; it++) {
    g.fill(0);
    let gb = 0;
    for (let k = 0; k < n; k++) {
      let z = b;
      const r = Z[k];
      for (let j = 0; j < d; j++) z += w[j] * r[j];
      const e = sigmoid(z) - y[k];
      gb += e;
      for (let j = 0; j < d; j++) g[j] += e * r[j];
    }
    for (let j = 0; j < d; j++) w[j] -= lr * (g[j] / n + l2 * w[j]);
    b -= lr * (gb / n);
  }
  return { w, b, mean, std };
}

/** Probability from a fitted model for one feature row. */
export function predict(model, row) {
  let z = model.b;
  for (let j = 0; j < row.length; j++) z += model.w[j] * Math.max(-5, Math.min(5, (row[j] - model.mean[j]) / model.std[j]));
  return sigmoid(z);
}

/** Area under the ROC curve: the chance a random "up" case gets a higher probability than a random "down" one. */
export function auc(probs, ys) {
  const pairs = probs.map((p, i) => [p, ys[i]]).sort((a, b) => a[0] - b[0]);
  let pos = 0, neg = 0, rankSum = 0;
  for (let i = 0; i < pairs.length;) {
    let j = i;
    while (j < pairs.length && pairs[j][0] === pairs[i][0]) j++;
    const avgRank = (i + j + 1) / 2;
    for (let k = i; k < j; k++) if (pairs[k][1]) { pos++; rankSum += avgRank; } else neg++;
    i = j;
  }
  return pos && neg ? (rankSum - (pos * (pos + 1)) / 2) / (pos * neg) : 0.5;
}

/** Out-of-sample scorecard for predictions whose outcomes are known. */
export function scorecard(probs, fwd, threshold = 0.5) {
  const idx = probs.map((p, i) => i).filter((i) => probs[i] != null && fwd[i] != null);
  if (idx.length < 20) return null;
  const ys = idx.map((i) => (fwd[i] > 0 ? 1 : 0));
  const ps = idx.map((i) => probs[i]);
  const hits = idx.filter((i, k) => (ps[k] > threshold) === (ys[k] === 1)).length;
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const confident = idx.filter((i) => probs[i] > 0.55);
  return {
    n: idx.length,
    hitRate: hits / idx.length,
    baseRate: avg(ys),
    auc: auc(ps, ys),
    brier: avg(ps.map((p, k) => (p - ys[k]) ** 2)),
    avgFwdPct: avg(idx.map((i) => fwd[i])) * 100,
    confidentN: confident.length,
    confidentFwdPct: confident.length ? avg(confident.map((i) => fwd[i])) * 100 : null,
    confidentHit: confident.length ? confident.filter((i) => fwd[i] > 0).length / confident.length : null,
  };
}

const wfCache = new WeakMap();

/**
 * Walk-forward predictions for every bar. Refits every `step` bars on all samples whose outcome is known
 * (optionally only the last `window`). opt: { h = 20, step = 21, minTrain = 252, window = 0, l2, iters }.
 * Returns { prob[], fwd[], refits, start, scorecard, model (the latest fit), importance }.
 */
export function walkForward(bars, opt = {}) {
  const o = { h: 20, step: 21, minTrain: 252, window: 0, l2: 0.05, iters: 200, ...opt };
  const key = JSON.stringify(o);
  const hit = wfCache.get(bars)?.[key];
  if (hit) return hit;
  const F = features(bars);
  const c = bars.map((b) => b.c);
  const fwd = c.map((_, i) => forward(c, i, o.h));
  const prob = new Array(c.length).fill(null);
  let model = null, refits = 0, start = null;
  for (let t = WARMUP; t < c.length; t++) {
    if (model == null || (t - start) % o.step === 0) {
      const lastKnown = t - o.h; // sample i is usable only if i + h <= t
      const from = o.window ? Math.max(WARMUP, lastKnown - o.window) : WARMUP;
      const X = [], y = [];
      for (let i = from; i <= lastKnown; i++) if (F[i] && fwd[i] != null) { X.push(F[i]); y.push(fwd[i] > 0 ? 1 : 0); }
      if (X.length >= o.minTrain && y.some((v) => v) && y.some((v) => !v)) {
        model = fitLogistic(X, y, o);
        refits++;
        if (start == null) start = t;
      } else if (model == null) continue;
    }
    if (F[t]) prob[t] = predict(model, F[t]);
  }
  const res = { prob, fwd, refits, start, model, h: o.h, scorecard: scorecard(prob, fwd), importance: model ? importance(model) : [] };
  wfCache.set(bars, { ...(wfCache.get(bars) || {}), [key]: res });
  return res;
}

/** Features ranked by how hard the model leans on them (standardised weights). */
export function importance(model) {
  return FEATURES.map(([key, label], j) => ({ key, label, weight: model.w[j] }))
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
}

/** Contribution of each feature to today's prediction, in log-odds (positive pushes towards "up"). */
export function explain(model, row) {
  return FEATURES.map(([key, label], j) => ({ key, label, value: row[j], push: model.w[j] * Math.max(-5, Math.min(5, (row[j] - model.mean[j]) / model.std[j])) }))
    .sort((a, b) => Math.abs(b.push) - Math.abs(a.push));
}

/**
 * Pooled training across many stocks (used by scripts/train.mjs). Each stock is split in time into
 * fit (first 56%), validation (next 14%) and test (last 30%), with an h-bar gap between parts so no outcome
 * leaks forward. The L2 strength is chosen on validation, the model is refit on fit + validation, and the
 * reported scorecard comes only from the untouched test part. series: [{ symbol, bars }].
 */
export function trainPooled(series, opt = {}) {
  const o = { h: 20, trainFrac: 0.7, valFrac: 0.2, l2Grid: [0.005, 0.02, 0.05, 0.2, 1], iters: 400, ...opt };
  const fit = { X: [], y: [] }, val = { X: [], y: [] }, test = [];
  const used = [];
  for (const { symbol, bars } of series) {
    if (!bars || bars.length < WARMUP + 300) continue;
    const F = features(bars);
    const c = bars.map((b) => b.c);
    const idx = F.map((_, i) => i).filter((i) => F[i] && forward(c, i, o.h) != null);
    if (idx.length < 200) continue;
    const cut = idx[Math.floor(idx.length * o.trainFrac)];
    const vcut = idx[Math.floor(idx.length * o.trainFrac * (1 - o.valFrac))];
    for (const i of idx) {
      const f = forward(c, i, o.h);
      const lab = f > 0 ? 1 : 0;
      if (i + o.h <= vcut) { fit.X.push(F[i]); fit.y.push(lab); }
      else if (i > vcut + o.h && i + o.h <= cut) { val.X.push(F[i]); val.y.push(lab); }
      else if (i > cut + o.h) test.push({ row: F[i], f });
    }
    used.push(symbol);
  }
  if (fit.X.length < 500 || val.X.length < 50 || test.length < 50) throw new Error('Not enough history to train: need several stocks with 2+ years each.');
  const tuning = o.l2Grid.map((l2) => {
    const m = fitLogistic(fit.X, fit.y, { ...o, l2 });
    return { l2, valAuc: auc(val.X.map((r) => predict(m, r)), val.y) };
  });
  const best = tuning.reduce((a, b) => (b.valAuc > a.valAuc ? b : a));
  const m = fitLogistic([...fit.X, ...val.X], [...fit.y, ...val.y], { ...o, l2: best.l2 });
  const sc = scorecard(test.map((t) => predict(m, t.row)), test.map((t) => t.f));
  return {
    version: 1, h: o.h, features: FEATURES.map((f) => f[0]), ...m, l2: best.l2, tuning,
    trainedOn: used, samples: { fit: fit.X.length, validation: val.X.length, test: test.length }, oos: sc, importance: importance(m),
  };
}
