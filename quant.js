// Compass Quant Ensemble (v3): a systematic, continuous-position trend/momentum model in the style used by
// managed-futures and systematic equity desks. Pure; every value at bar i uses only data up to and including bar i.
//
// 1. Forecasts. Each rule turns prices into a continuous forecast, risk-adjusted by the instrument's own volatility:
//    - EWMAC(f, 4f): (EMA_f − EMA_4f) ÷ σ_price for f = 8, 16, 32, 64 (trend at four speeds)
//    - Breakout(n): (close − midpoint of the n-day range) ÷ range for n = 20, 80, 160
//    - Risk-adjusted momentum(n): n-day return ÷ (σ_daily · √n) for n = 126, 252
//    - Short-term reversal: −(close − EMA_5) ÷ σ_price (small, often negative-skill; the weights decide)
//    - ML (optional): 2 · (P(up) − 0.5) from the walk-forward model
//    σ_price is an EWMA (span 36) of daily price changes, i.e. a volatility in price units.
// 2. Scaling. Each forecast is multiplied by 10 ÷ (mean |forecast| so far), expanding window, so every rule speaks
//    the same units (average absolute value 10), then capped at ±20.
// 3. Combination. Every 21 days, from the last `window` days of each rule's realised returns (position = forecast/10
//    held from the previous close): μ = mean returns, Σ = covariance shrunk halfway to its diagonal (Ledoit-Wolf
//    style, fixed λ = 0.5). Weights ∝ max(0, Σ⁻¹μ) (mean-variance, long-only in rules), normalised to sum to 1. Rules
//    with no edge get zero. If no rule has an edge, the combined forecast is 0 (abstain).
// 4. Diversification multiplier: FDM = 1 ÷ √(wᵀ C w) with C the rules' correlation matrix, capped at 2.5, so a
//    blend of uncorrelated rules isn't under-sized.
// 5. Smoothing: the combined forecast is an EWMA (span 5 by default) and sizing uses 0.7·σ₃₆ + 0.3·σ₂₅₂, both to
//    cut turnover from noise.
// 6. Position: combined F = clip(FDM · Σ wₖ fₖ, −20, 20). Long-only target weight = clip(F ÷ 10, 0, 2) × σ* ÷ σ_ann,
//    capped at 1 (no leverage), where σ* is the volatility target and σ_ann the instrument's annualised volatility.
// 7. Execution (in strategies.js): trade to the target at the next open only when it moves by more than the buffer,
//    paying costs on the traded amount. This keeps turnover and costs down.

import { ema } from './strategies.js';
import { walkForward } from './learn.js';

const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** EWMA standard deviation of daily price changes (price units), span n. */
export function ewmaPriceVol(c, n = 36) {
  const a = 2 / (n + 1);
  const out = new Array(c.length).fill(null);
  let v = null;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    v = v == null ? d * d : a * d * d + (1 - a) * v;
    if (i >= n) out[i] = Math.sqrt(v);
  }
  return out;
}

/** EWMA annualised volatility of daily returns, span n. */
export function ewmaVol(c, n = 36) {
  const a = 2 / (n + 1);
  const out = new Array(c.length).fill(null);
  let v = null;
  for (let i = 1; i < c.length; i++) {
    const r = c[i] / c[i - 1] - 1;
    v = v == null ? r * r : a * r * r + (1 - a) * v;
    if (i >= n) out[i] = Math.sqrt(v * 252);
  }
  return out;
}

/** Raw (unscaled) forecasts for every rule. Returns { names, raw: number|null[][] }. */
export function rawForecasts(bars, { ml = false, h = 20 } = {}) {
  const c = bars.map((b) => b.c), hi = bars.map((b) => b.h), lo = bars.map((b) => b.l);
  const n = c.length;
  const pv = ewmaPriceVol(c);
  const rules = [];
  for (const f of [8, 16, 32, 64]) {
    const fast = ema(c, f), slow = ema(c, 4 * f);
    rules.push([`EWMAC ${f}/${4 * f}`, c.map((_, i) => (fast[i] != null && slow[i] != null && pv[i] > 0 ? (fast[i] - slow[i]) / pv[i] : null))]);
  }
  for (const w of [20, 80, 160]) {
    const out = new Array(n).fill(null);
    for (let i = w - 1; i < n; i++) {
      let mx = -Infinity, mn = Infinity;
      for (let k = i - w + 1; k <= i; k++) { if (hi[k] > mx) mx = hi[k]; if (lo[k] < mn) mn = lo[k]; }
      out[i] = mx > mn ? (c[i] - (mx + mn) / 2) / (mx - mn) : 0;
    }
    rules.push([`Breakout ${w}`, out]);
  }
  const dv = ewmaVol(c).map((v) => (v == null ? null : v / Math.sqrt(252)));
  for (const w of [126, 252]) {
    rules.push([`Momentum ${w}`, c.map((x, i) => (i >= w && dv[i] > 0 ? (x / c[i - w] - 1) / (dv[i] * Math.sqrt(w)) : null))]);
  }
  const e5 = ema(c, 5);
  rules.push(['Reversal 5', c.map((x, i) => (e5[i] != null && pv[i] > 0 ? -(x - e5[i]) / pv[i] : null))]);
  if (ml) {
    const prob = walkForward(bars, { h }).prob;
    rules.push(['ML model', prob.map((p) => (p == null ? null : 2 * (p - 0.5)))]);
  }
  return { names: rules.map((r) => r[0]), raw: rules.map((r) => r[1]) };
}

/** Scale each forecast to an average absolute value of 10 using only past values (min `minObs`), cap ±20. */
export function scaleForecasts(raw, minObs = 250) {
  return raw.map((xs) => {
    let sum = 0, cnt = 0;
    return xs.map((x) => {
      if (x == null || !Number.isFinite(x)) return null;
      sum += Math.abs(x); cnt++;
      if (cnt < minObs || sum === 0) return null;
      return clip((x * 10) / (sum / cnt), -20, 20);
    });
  });
}

/** Solve A x = b (small dense system) by Gaussian elimination with partial pivoting; null if singular. */
export function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-18) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * Rule weights from a matrix of rule returns R[k][t]: w ∝ max(0, Σ_shrunk⁻¹ μ), normalised; plus the forecast
 * diversification multiplier. Returns { w, fdm, mu, corr }.
 */
export function combineWeights(R, lambda = 0.5) {
  const K = R.length, T = R[0]?.length || 0;
  if (!K || T < 60) return { w: new Array(K).fill(0), fdm: 1, mu: new Array(K).fill(0), corr: null };
  const mu = R.map((xs) => xs.reduce((a, x) => a + x, 0) / T);
  const cov = Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => {
    let s = 0; for (let t = 0; t < T; t++) s += (R[i][t] - mu[i]) * (R[j][t] - mu[j]);
    return s / (T - 1);
  }));
  const shr = cov.map((row, i) => row.map((v, j) => (i === j ? v : (1 - lambda) * v)));
  const ridge = shr.map((row, i) => row.map((v, j) => (i === j ? v + 1e-12 : v)));
  const x = solve(ridge, mu) || mu.map((m, i) => (cov[i][i] > 0 ? m / cov[i][i] : 0));
  const pos = x.map((v) => Math.max(0, v));
  const s = pos.reduce((a, v) => a + v, 0);
  const w = s > 0 ? pos.map((v) => v / s) : new Array(K).fill(0);
  const sd = cov.map((row, i) => Math.sqrt(Math.max(row[i], 0)));
  const corr = cov.map((row, i) => row.map((v, j) => (sd[i] > 0 && sd[j] > 0 ? v / (sd[i] * sd[j]) : i === j ? 1 : 0)));
  let q = 0;
  for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) q += w[i] * w[j] * corr[i][j];
  const fdm = s > 0 && q > 0 ? Math.min(2.5, 1 / Math.sqrt(q)) : 1;
  return { w, fdm, mu, corr };
}

/**
 * Full model: scaled forecasts, rolling combination, combined forecast and long-only target weight per bar.
 * p: { window (days of rule returns for weights), every (refit spacing), volTarget (annual, e.g. 0.2), ml, h }
 */
export function quantModel(bars, p = {}) {
  const window = Math.max(60, p.window ?? 252), every = p.every ?? 21, vt = p.volTarget ?? 0.2;
  const c = bars.map((b) => b.c), n = c.length;
  const { names, raw } = rawForecasts(bars, { ml: !!p.ml, h: p.h ?? 20 });
  const f = scaleForecasts(raw);
  const K = names.length;
  const r = c.map((x, i) => (i > 0 ? x / c[i - 1] - 1 : 0));
  // Sizing volatility blends a fast (36-day) and a slow (1-year) estimate so the position doesn't jump with every
  // volatility spike: σ = 0.7·σ_fast + 0.3·σ_slow.
  const vFast = ewmaVol(c), vSlow = ewmaVol(c, 252);
  const vol = vFast.map((v, i) => (v == null ? null : vSlow[i] == null ? v : 0.7 * v + 0.3 * vSlow[i]));
  const sa = 2 / ((p.smooth ?? 5) + 1);
  let Fs = null;
  const combined = new Array(n).fill(null), target = new Array(n).fill(null), weightsAt = new Array(n).fill(null), fdmAt = new Array(n).fill(null);
  let cur = null;
  for (let i = 0; i < n; i++) {
    const first = i - window + 1;
    if (first < 2) continue;
    if (cur == null || i % every === 0) {
      // Rule k's realised return on day t: forecast at the close of t−1 (in units of 10 = full position) × r[t].
      const R = [];
      for (let k = 0; k < K; k++) {
        const xs = [];
        for (let t = first; t <= i; t++) xs.push(f[k][t - 1] == null ? 0 : (f[k][t - 1] / 10) * r[t]);
        R.push(xs);
      }
      cur = combineWeights(R);
    }
    weightsAt[i] = cur.w; fdmAt[i] = cur.fdm;
    let F = 0, any = false;
    for (let k = 0; k < K; k++) if (f[k][i] != null && cur.w[k] > 0) { F += cur.w[k] * f[k][i]; any = true; }
    if (!any) { combined[i] = 0; target[i] = 0; Fs = 0; continue; }
    F = clip(cur.fdm * F, -20, 20);
    // Smooth the combined forecast (EWMA, span `smooth`) to cut turnover; span 1 = no smoothing.
    Fs = Fs == null ? F : sa * F + (1 - sa) * Fs;
    F = Fs;
    combined[i] = F;
    const scale = vol[i] > 0 ? vt / vol[i] : 0;
    target[i] = clip(clip(F / 10, 0, 2) * scale, 0, 1);
  }
  const why = (i) => {
    const w = weightsAt[i];
    if (!w) return 'warming up';
    const parts = names.map((nm, k) => ({ nm, contrib: f[k][i] != null ? w[k] * f[k][i] : 0, w: w[k] })).filter((x) => x.w > 0).sort((a, b) => Math.abs(b.contrib) - Math.abs(a.contrib)).slice(0, 3);
    return `forecast ${combined[i] == null ? '—' : combined[i].toFixed(1)} (FDM ${fdmAt[i].toFixed(2)}, vol ${vol[i] ? (vol[i] * 100).toFixed(0) : '?'}%); top rules ${parts.map((x) => `${x.nm} ${x.contrib >= 0 ? '+' : ''}${x.contrib.toFixed(1)} (w ${(x.w * 100).toFixed(0)}%)`).join(', ') || 'none'}`;
  };
  return { names, forecasts: f, combined, target, weightsAt, fdmAt, vol, why };
}
