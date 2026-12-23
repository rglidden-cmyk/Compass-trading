// quant31.js — Compass Quant Ensemble v3.1 (experimental).
// Same pipeline as v3 (quant.js) with these options, each OFF when its value equals v3's:
//   weights:      'mv' (v3) | 'shrunk' | 'handcrafted' | 'equal' (experiment A-005)
//   refit:        days between weight refits (v3: 21)
//   ruleCosts:    charge each rule its own trading cost before weighting (v3: false)
//   costPerSide:  fraction per side used by ruleCosts (default 0.0005)
//   maxRuleWeight: cap on any rule's weight (v3: 1 = no cap)
//   fdmFrom:      'returns' (v3) | 'forecasts'
//   volFloorPct:  floor the vol forecast at this percentile of its own history (v3: null = off)
//   floor:        long-bias floor as a multiple of the vol-scaled position (v3: 0)
//   offset:       constant added to the combined forecast (v3: 0)
// Every value at bar i uses only data up to bar i. See docs/ALGO_IMPROVEMENT_PLAYBOOK.md Parts 3 and 5.
import { rawForecasts, scaleForecasts, combineWeights, ewmaVol } from './quant.js';

const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Cap each weight and renormalise, redistributing excess proportionally (Part 3.3.3). */
export function capAndRenormalise(w, cap) {
  const K = w.length;
  if (!K) return w;
  if (cap * K < 1) cap = 1 / K;
  let x = w.map((v) => Math.max(0, v));
  const s0 = x.reduce((a, v) => a + v, 0);
  if (!(s0 > 0)) return x;
  x = x.map((v) => v / s0);
  for (let it = 0; it < 50; it++) {
    const over = x.map((v) => v > cap + 1e-12);
    if (!over.some(Boolean)) break;
    const excess = x.reduce((a, v, i) => a + (over[i] ? v - cap : 0), 0);
    const free = x.reduce((a, v, i) => a + (over[i] ? 0 : v), 0);
    x = x.map((v, i) => (over[i] ? cap : free > 0 ? v + (excess * v) / free : v));
  }
  return x;
}

/** Average-linkage clustering on a correlation matrix (Part 3.3.4). */
export function clusterRules(corr, threshold = 0.7) {
  let cl = corr.map((_, i) => [i]);
  const link = (A, B) => { let s = 0; for (const i of A) for (const j of B) s += corr[i][j]; return s / (A.length * B.length); };
  while (cl.length > 2) {
    let best = -Infinity, bi = -1, bj = -1;
    for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
      const l = link(cl[i], cl[j]); if (l > best) { best = l; bi = i; bj = j; }
    }
    if (best < threshold) break;
    cl[bi] = cl[bi].concat(cl[bj]); cl.splice(bj, 1);
  }
  return cl;
}

/**
 * Complete average-linkage clustering (experiment A-007). Same as clusterRules, but it keeps merging until no pair of
 * clusters is correlated above the threshold, including the last two. clusterRules stops at two clusters whatever
 * their correlation; it is left exactly as it was because the frozen champion uses it.
 */
export function clusterRulesFull(corr, threshold = 0.7) {
  let cl = corr.map((_, i) => [i]);
  const link = (A, B) => { let s = 0; for (const i of A) for (const j of B) s += corr[i][j]; return s / (A.length * B.length); };
  while (cl.length > 1) {
    let best = -Infinity, bi = -1, bj = -1;
    for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
      const l = link(cl[i], cl[j]); if (l > best) { best = l; bi = i; bj = j; }
    }
    if (best < threshold) break;
    cl[bi] = cl[bi].concat(cl[bj]); cl.splice(bj, 1);
  }
  return cl;
}

/** Pairwise correlation over indices where both series are non-null. */
function corrPair(a, b, from, to) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let t = from; t <= to; t++) {
    const x = a[t], y = b[t];
    if (x == null || y == null) continue;
    n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
  }
  if (n < 30) return 0;
  const cov = sab / n - (sa / n) * (sb / n), va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
  return va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0;
}

/** Forecast correlation matrix over [from, to] with negatives floored at 0. */
function forecastCorr(f, from, to) {
  const K = f.length;
  const C = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let i = 0; i < K; i++) for (let j = i; j < K; j++) {
    const v = i === j ? 1 : Math.max(0, corrPair(f[i], f[j], from, to));
    C[i][j] = C[j][i] = v;
  }
  return C;
}

const fdmOf = (w, C, cap = 2.5) => {
  let q = 0;
  for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) q += w[i] * w[j] * C[i][j];
  return q > 0 ? Math.min(cap, 1 / Math.sqrt(q)) : 1;
};

/**
 * Kalman-filter trend (local linear trend model; Kalman 1960, applied to trend following by Benhamou 2016).
 * State x_t = [level, slope] of log price: x_t = F·x_{t−1} + w, F = [[1,1],[0,1]], w ~ N(0, Q); observation
 * y_t = level + v, v ~ N(0, r). r is the recent variance of daily log returns (EWMA, 36-day half-life style);
 * Q = diag(q_l·r, q_s·r) with fixed, pre-set ratios q_l = 1e-2, q_s = 1e-4 (a slow, smooth slope). Forecast =
 * slope ÷ √r, the estimated drift per unit of noise. Causal: each value uses data up to that day only.
 */
export function kalmanTrend(c, { ql = 1e-2, qs = 1e-4 } = {}) {
  const n = c.length, out = new Array(n).fill(null);
  if (n < 2) return out;
  let L = Math.log(c[0]), S = 0, P00 = 1e-2, P01 = 0, P11 = 1e-4, v = 1e-4;
  const a = 2 / (36 + 1);
  for (let t = 1; t < n; t++) {
    const y = Math.log(c[t]), dr = y - Math.log(c[t - 1]);
    v = (1 - a) * v + a * dr * dr; const r = Math.max(1e-8, v);
    // predict
    const Lp = L + S, Sp = S;
    const p00 = P00 + 2 * P01 + P11 + ql * r, p01 = P01 + P11, p11 = P11 + qs * r;
    // update
    const k = p00 + r, K0 = p00 / k, K1 = p01 / k, e = y - Lp;
    L = Lp + K0 * e; S = Sp + K1 * e;
    P00 = (1 - K0) * p00; P01 = (1 - K0) * p01; P11 = p11 - K1 * p01;
    if (t >= 60) out[t] = S / Math.sqrt(r);
  }
  return out;
}

/**
 * Linear-trend signal (Baltas & Kosowski 2013, "TREND"): fit log price on time over the last L days by least squares
 * and use the slope's t-statistic, clipped to ±10, as the forecast. Fitting the whole path reacts less to single days
 * than return-sign rules, which they found cuts turnover by about two thirds. Causal (data up to each day only).
 */
export function linearTrend(c, L = 252) {
  const n = c.length, out = new Array(n).fill(null);
  const y = c.map((x) => Math.log(x));
  const xm = (L - 1) / 2, sxx = (L * (L * L - 1)) / 12; // Σ(x − x̄)² for x = 0..L−1
  for (let t = L - 1; t < n; t++) {
    let ym = 0; for (let k = 0; k < L; k++) ym += y[t - L + 1 + k]; ym /= L;
    let sxy = 0; for (let k = 0; k < L; k++) sxy += (k - xm) * (y[t - L + 1 + k] - ym);
    const b = sxy / sxx, a = ym - b * xm;
    let sse = 0; for (let k = 0; k < L; k++) { const e = y[t - L + 1 + k] - (a + b * k); sse += e * e; }
    const se = Math.sqrt(sse / (L - 2) / sxx);
    out[t] = se > 0 ? Math.max(-10, Math.min(10, b / se)) : 0;
  }
  return out;
}

/**
 * Yang-Zhang volatility (Yang & Zhang 2000), annualised, over a rolling window of n days:
 * σ² = σ²_overnight + k·σ²_open→close + (1 − k)·σ²_Rogers-Satchell, k = 0.34 / (1.34 + (n + 1)/(n − 1)).
 * Overnight = ln(O_t / C_{t−1}); open→close = ln(C_t / O_t); RS = ln(H/C)·ln(H/O) + ln(L/C)·ln(L/O).
 * Uses each bar's own OHLC, so it is less noisy than close-to-close for the same window. Causal.
 */
export function yangZhangVol(bars, n = 60) {
  const N = bars.length, out = new Array(N).fill(null);
  const k = 0.34 / (1.34 + (n + 1) / (n - 1));
  const on = [], oc = [], rs = [];
  for (let i = 1; i < N; i++) {
    const { o, h, l, c } = bars[i], pc = bars[i - 1].c;
    if (!(o > 0 && h > 0 && l > 0 && c > 0 && pc > 0)) { on.push(0); oc.push(0); rs.push(0); }
    else { on.push(Math.log(o / pc)); oc.push(Math.log(c / o)); rs.push(Math.log(h / c) * Math.log(h / o) + Math.log(l / c) * Math.log(l / o)); }
    if (on.length >= n) {
      const w = (a) => a.slice(-n), v = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1); };
      const rsm = w(rs).reduce((x, y) => x + y, 0) / n;
      out[i] = Math.sqrt(Math.max(0, v(w(on)) + k * v(w(oc)) + (1 - k) * rsm) * 252);
    }
  }
  return out;
}

export function quantModel31(bars, p = {}) {
  const window = Math.max(60, p.window ?? 252), refit = p.refit ?? 21, vt = p.volTarget ?? 0.2;
  const mode = p.weights ?? 'mv', cap = p.maxRuleWeight ?? 1, cps = p.costPerSide ?? 0.0005;
  const c = bars.map((b) => b.c), n = c.length;
  // Optional: drop rules whose name starts with any prefix in p.exclude (e.g. ['EWMAC 8/', 'Reversal']).
  const all = rawForecasts(bars, { ml: !!p.ml, h: p.h ?? 20 });
  const keep = all.names.map((nm, k) => (p.exclude?.some((x) => nm.startsWith(x)) ? -1 : k)).filter((k) => k >= 0);
  const names = keep.map((k) => all.names[k]), raw = keep.map((k) => all.raw[k]);
  if (p.kalman) { names.push('Kalman trend'); raw.push(kalmanTrend(bars.map((b) => b.c))); }
  if (p.lintrend) { names.push('Linear trend 252'); raw.push(linearTrend(bars.map((b) => b.c), 252)); }
  const f = scaleForecasts(raw);
  const K = names.length;
  const r = c.map((x, i) => (i > 0 ? x / c[i - 1] - 1 : 0));

  // Volatility: v3 blend, plus an optional floor at a percentile of its own history up to i.
  // Option: Yang-Zhang range-based estimator for the fast leg (uses open, high, low and close; Yang & Zhang 2000).
  const vFast = p.volEstimator === 'yz' ? yangZhangVol(bars) : ewmaVol(c), vSlow = ewmaVol(c, 252);
  const vol = vFast.map((v, i) => (v == null ? null : vSlow[i] == null ? v : 0.7 * v + 0.3 * vSlow[i]));
  if (p.volFloorPct != null) {
    const hist = [];
    for (let i = 0; i < n; i++) {
      if (vol[i] == null) continue;
      hist.push(vol[i]);
      if (hist.length >= 252) {
        // O(n log n) per step is fine for a sketch; replace with a running order statistic if slow.
        const s = [...hist].sort((a, b) => a - b);
        const fl = s[Math.floor(p.volFloorPct * (s.length - 1))];
        vol[i] = Math.max(vol[i], fl);
      }
    }
  }

  const sa = 2 / ((p.smooth ?? 5) + 1);
  let Fs = null, cur = null;
  const combined = new Array(n).fill(null), target = new Array(n).fill(null);
  const weightsAt = new Array(n).fill(null), fdmAt = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    const first = i - window + 1;
    if (first < 2) continue;
    if (cur == null || i % refit === 0) {
      // Rule returns over the window: v3 uses (f/10)·r; ruleCosts also charges each rule its own trades.
      const R = [];
      for (let k = 0; k < K; k++) {
        const xs = [];
        let prev = 0;
        for (let t = first; t <= i; t++) {
          const pos = f[k][t - 1] == null ? 0 : f[k][t - 1] / 10;
          let ret = pos * r[t];
          if (p.ruleCosts) {
            const lp = clip(pos, 0, 2);
            ret -= Math.abs(lp - prev) * cps;
            prev = lp;
          }
          xs.push(ret);
        }
        R.push(xs);
      }
      const base = combineWeights(R);
      let w = base.w;
      if (mode === 'shrunk') {
        const a = window / (window + 750), eq = 1 / K;
        w = w.map((x) => a * x + (1 - a) * eq);
      } else if (mode === 'handcrafted') {
        const C = forecastCorr(f, first, i);
        const cl = clusterRules(C, 0.7);
        w = new Array(K).fill(0);
        for (const g of cl) for (const k of g) w[k] = 1 / cl.length / g.length;
      } else if (mode === 'equal') {
        // Experiment A-005: the same share for every rule that has a forecast today, and nothing fitted. A year of
        // returns is far too short to tell the rules apart (DeMiguel, Garlappi & Uppal 2009).
        const m = f.reduce((a, fk) => a + (fk[i] != null ? 1 : 0), 0);
        w = f.map((fk) => (m && fk[i] != null ? 1 / m : 0));
      }
      if (cap < 1) w = capAndRenormalise(w, cap);
      // The diversification multiplier must match the weights in use. For 'equal' it is the champion's own formula
      // (the rules' return correlations over the same window), applied to the equal weights.
      const fdm = (p.fdmFrom ?? 'returns') === 'forecasts' ? fdmOf(w, forecastCorr(f, first, i))
        : mode === 'equal' ? (base.corr ? fdmOf(w, base.corr) : 1) : base.fdm;
      cur = { w, fdm };
    }
    weightsAt[i] = cur.w; fdmAt[i] = cur.fdm;

    let F = 0, any = false;
    for (let k = 0; k < K; k++) if (f[k][i] != null && cur.w[k] > 0) { F += cur.w[k] * f[k][i]; any = true; }
    if (!any) { combined[i] = 0; target[i] = 0; Fs = 0; continue; }
    F = clip(cur.fdm * F + (p.offset ?? 0), -20, 20);
    Fs = Fs == null ? F : sa * F + (1 - sa) * Fs;
    F = Fs; combined[i] = F;

    const scale = vol[i] > 0 ? vt / vol[i] : 0;
    let tgt = clip(clip(F / 10, 0, 2) * scale, 0, 1);
    if ((p.floor ?? 0) > 0 && F > 0) tgt = Math.max(tgt, Math.min(1, p.floor * scale));
    target[i] = tgt;
  }

  const why = (i) => {
    const w = weightsAt[i];
    if (!w) return 'warming up';
    const top = names.map((nm, k) => ({ nm, c: f[k][i] != null ? w[k] * f[k][i] : 0, w: w[k] }))
      .filter((x) => x.w > 0).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, 3);
    return `v3.1 forecast ${combined[i] == null ? '—' : combined[i].toFixed(1)} (FDM ${fdmAt[i].toFixed(2)}, vol ${vol[i] ? (vol[i] * 100).toFixed(0) : '?'}%); top ${top.map((x) => `${x.nm} ${x.c >= 0 ? '+' : ''}${x.c.toFixed(1)}`).join(', ') || 'none'}`;
  };
  return { names, forecasts: f, combined, target, weightsAt, fdmAt, vol, why };
}
