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
  ['ret3m', '3-month return'],
  ['riskAdj', '1-year return per unit of volatility'],
  ['volume', 'Volume vs its yearly norm'],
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
  const lv = bars.map((b) => Math.log(1 + Math.max(0, b.v || 0)));
  const lv20 = sma(lv, 20), lv252 = sma(lv, 252);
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
      c[i] / c[i - 63] - 1,
      (c[i] / c[i - 252] - 1) / Math.max(0.05, v252[i]),
      lv20[i] != null && lv252[i] != null ? lv20[i] - lv252[i] : 0,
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
  const { l2 = 0.05, iters = 300, lr = 0.5, init = null } = opt;
  const n = X.length, d = X[0].length;
  const mean = new Array(d).fill(0), std = new Array(d).fill(0);
  for (const r of X) for (let j = 0; j < d; j++) mean[j] += r[j] / n;
  for (const r of X) for (let j = 0; j < d; j++) std[j] += (r[j] - mean[j]) ** 2 / n;
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j]) || 1;
  const Z = X.map((r) => r.map((v, j) => Math.max(-5, Math.min(5, (v - mean[j]) / std[j]))));
  // Warm start (walk-forward refits): the previous fit is already close, so far fewer iterations are needed.
  const w = init && init.w.length === d ? [...init.w] : new Array(d).fill(0);
  const base = y.reduce((a, b) => a + b, 0) / n;
  let b = init ? init.b : Math.log(Math.max(1e-6, base) / Math.max(1e-6, 1 - base));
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

/**
 * Gradient-boosted decision stumps (logistic loss, Newton leaf values, histogram splits). Catches thresholds and
 * non-linear effects the logistic model can't (e.g. "only very high volatility matters"). Trees ignore scale,
 * so no standardisation. opt: { rounds = 60, lr = 0.1, bins = 16, lambda = 5, minLeaf = 40 }.
 */
export function fitGBM(X, y, opt = {}) {
  const { rounds = 60, lr = 0.1, bins = 16, lambda = 5, minLeaf = 40 } = opt;
  const n = X.length, d = X[0].length;
  const edges = [];
  for (let j = 0; j < d; j++) {
    const col = X.map((r) => r[j]).sort((a, b) => a - b);
    const e = [];
    for (let k = 1; k < bins; k++) { const v = col[Math.floor((k / bins) * (n - 1))]; if (!e.length || v > e.at(-1)) e.push(v); }
    edges.push(e);
  }
  const B = X.map((r) => r.map((v, j) => { const e = edges[j]; let lo = 0, hi = e.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v <= e[m]) hi = m; else lo = m + 1; } return lo; }));
  const base0 = y.reduce((a, b) => a + b, 0) / n;
  const base = Math.log(Math.max(1e-6, base0) / Math.max(1e-6, 1 - base0));
  const F = new Float64Array(n).fill(base);
  const stumps = [];
  const gain = new Array(d).fill(0);
  for (let t = 0; t < rounds; t++) {
    const g = new Float64Array(n), h = new Float64Array(n);
    let G = 0, H = 0;
    for (let k = 0; k < n; k++) { const p = sigmoid(F[k]); g[k] = y[k] - p; h[k] = Math.max(1e-6, p * (1 - p)); G += g[k]; H += h[k]; }
    let best = null;
    for (let j = 0; j < d; j++) {
      const nb = edges[j].length + 1;
      const gs = new Float64Array(nb), hs = new Float64Array(nb), cs = new Int32Array(nb);
      for (let k = 0; k < n; k++) { const b = B[k][j]; gs[b] += g[k]; hs[b] += h[k]; cs[b]++; }
      let GL = 0, HL = 0, CL = 0;
      for (let b = 0; b < nb - 1; b++) {
        GL += gs[b]; HL += hs[b]; CL += cs[b];
        if (CL < minLeaf || n - CL < minLeaf) continue;
        const GR = G - GL, HR = H - HL;
        const gn = (GL * GL) / (HL + lambda) + (GR * GR) / (HR + lambda) - (G * G) / (H + lambda);
        if (!best || gn > best.gain) best = { j, b, thr: edges[j][b], gain: gn, left: GL / (HL + lambda), right: GR / (HR + lambda) };
      }
    }
    if (!best || best.gain <= 1e-9) break;
    stumps.push({ j: best.j, thr: best.thr, left: best.left * lr, right: best.right * lr });
    gain[best.j] += best.gain;
    for (let k = 0; k < n; k++) F[k] += B[k][best.j] <= best.b ? best.left * lr : best.right * lr;
  }
  return { kind: 'gbm', base, stumps, gain };
}

export function predictGBM(m, row) {
  let z = m.base;
  for (const s of m.stumps) z += row[s.j] <= s.thr ? s.left : s.right;
  return sigmoid(z);
}

/** The ensemble's probability: the average of the logistic model and the boosted stumps (when there are any). */
export const predictBoth = (lin, gbm, row) => (gbm ? (predict(lin, row) + predictGBM(gbm, row)) / 2 : predict(lin, row));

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

/**
 * Platt scaling: fit p' = σ(a · logit(p) + b) on past (prediction, outcome) pairs, so "60%" means up about 60%
 * of the time. Returns null with too few pairs or a degenerate fit.
 */
export function fitPlatt(ps, ys) {
  if (ps.length < 120 || !ys.some((v) => v) || ys.every((v) => v)) return null; // need both outcomes
  const X = ps.map((p) => [Math.log(Math.max(1e-6, p) / Math.max(1e-6, 1 - p))]);
  const m = fitLogistic(X, ys, { l2: 0.01, iters: 200, lr: 0.5 });
  // Undo the standardisation so a and b act on the raw logit.
  const a = m.w[0] / m.std[0], b = m.b - (m.w[0] * m.mean[0]) / m.std[0];
  return a > 0 ? { a, b } : null; // a calibration that flips the ranking is noise: keep the raw probability
}
export const calibrate = (cal, p) => (cal ? sigmoid(cal.a * Math.log(Math.max(1e-6, p) / Math.max(1e-6, 1 - p)) + cal.b) : p);

const wfCache = new WeakMap();

/**
 * Walk-forward predictions for every bar. Refits every `step` bars on all samples whose outcome is known
 * (optionally only the last `window`). opt: { h = 20, step = 21, minTrain = 252, window = 0, l2, iters }.
 * Returns { prob[], fwd[], refits, start, scorecard, model (the latest fit), importance }.
 */
export function walkForward(bars, opt = {}) {
  const o = { h: 20, step: 21, gbmStep: 63, minTrain: 252, window: 0, l2: 0.05, iters: 200, gbm: true, calibrate: true, warmIters: 50, ...opt };
  const key = JSON.stringify(o);
  const hit = wfCache.get(bars)?.[key];
  if (hit) return hit;
  const F = features(bars);
  const c = bars.map((b) => b.c);
  const fwd = c.map((_, i) => forward(c, i, o.h));
  const prob = new Array(c.length).fill(null), probLin = new Array(c.length).fill(null), probGbm = new Array(c.length).fill(null), probRaw = new Array(c.length).fill(null);
  let model = null, gbm = null, cal = null, refits = 0, start = null;
  for (let t = WARMUP; t < c.length; t++) {
    if (model == null || (t - start) % o.step === 0) {
      const lastKnown = t - o.h; // sample i is usable only if i + h <= t
      const from = o.window ? Math.max(WARMUP, lastKnown - o.window) : WARMUP;
      const X = [], y = [];
      for (let i = from; i <= lastKnown; i++) if (F[i] && fwd[i] != null) { X.push(F[i]); y.push(fwd[i] > 0 ? 1 : 0); }
      if (X.length >= o.minTrain && y.some((v) => v) && y.some((v) => !v)) {
        model = fitLogistic(X, y, model ? { ...o, init: model, iters: o.warmIters } : o);
        if (o.gbm && (gbm == null || (t - start) % o.gbmStep === 0)) gbm = fitGBM(X, y, o);
        // Calibrate on earlier out-of-sample predictions whose outcomes are known by t (never on training fits).
        if (o.calibrate) {
          const ps = [], ys = [];
          for (let i = from; i <= lastKnown; i++) if (probRaw[i] != null && fwd[i] != null) { ps.push(probRaw[i]); ys.push(fwd[i] > 0 ? 1 : 0); }
          cal = fitPlatt(ps, ys);
        }
        refits++;
        if (start == null) start = t;
      } else if (model == null) continue;
    }
    if (F[t]) {
      probLin[t] = predict(model, F[t]);
      if (gbm) probGbm[t] = predictGBM(gbm, F[t]);
      probRaw[t] = gbm ? (probLin[t] + probGbm[t]) / 2 : probLin[t];
      prob[t] = calibrate(cal, probRaw[t]);
    }
  }
  const res = {
    prob, probRaw, probLin, probGbm, fwd, refits, start, model, gbm, calibration: cal, h: o.h,
    scorecard: scorecard(prob, fwd), linScorecard: scorecard(probLin, fwd), gbmScorecard: gbm ? scorecard(probGbm, fwd) : null,
    importance: model ? importance(model) : [], gbmImportance: gbm ? gbmImportance(gbm) : [],
  };
  wfCache.set(bars, { ...(wfCache.get(bars) || {}), [key]: res });
  return res;
}

/** Features ranked by how much the boosted stumps' splits on them improved the fit. */
export function gbmImportance(g) {
  const tot = g.gain.reduce((a, b) => a + b, 0) || 1;
  return FEATURES.map(([key, label], j) => ({ key, label, share: g.gain[j] / tot })).sort((a, b) => b.share - a.share);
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
  const allX = [...fit.X, ...val.X], allY = [...fit.y, ...val.y];
  const m = fitLogistic(allX, allY, { ...o, l2: best.l2 });
  const g = fitGBM(allX, allY, { rounds: o.rounds ?? 120 });
  const fwdT = test.map((t) => t.f);
  const sc = scorecard(test.map((t) => predictBoth(m, g, t.row)), fwdT);
  const scLin = scorecard(test.map((t) => predict(m, t.row)), fwdT);
  const scGbm = scorecard(test.map((t) => predictGBM(g, t.row)), fwdT);
  return {
    version: 1, h: o.h, features: FEATURES.map((f) => f[0]), ...m, l2: best.l2, tuning,
    gbm: { base: g.base, stumps: g.stumps }, gbmImportance: gbmImportance(g),
    trainedOn: used, samples: { fit: fit.X.length, validation: val.X.length, test: test.length }, oos: sc, oosLogistic: scLin, oosBoosted: scGbm, importance: importance(m),
  };
}
