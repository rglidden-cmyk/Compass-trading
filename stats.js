// Statistical validation: is a backtest result evidence, or noise? Pure: no DOM.
// Methods and their assumptions are documented in README → "Statistical validation".
import { mean, sd, PERIODS } from './risk.js';

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 via erf, |error| < 1.5e-7). */
export function normCdf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Inverse standard normal CDF (Acklam's rational approximation, relative error < 1.2e-9). */
export function normInv(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export function moments(x) {
  const m = mean(x), s = sd(x, 0);
  if (!(s > 0)) return { mean: m, sd: 0, skew: 0, kurt: 3 };
  const n = x.length;
  return { mean: m, sd: s, skew: x.reduce((a, v) => a + ((v - m) / s) ** 3, 0) / n, kurt: x.reduce((a, v) => a + ((v - m) / s) ** 4, 0) / n };
}

/**
 * t-statistic of the mean with Newey-West (Bartlett kernel) standard errors, robust to autocorrelation and
 * heteroskedasticity, e.g. from overlapping holding periods. Default lag: floor(4 (n/100)^(2/9)).
 */
export function neweyWestT(x, lags = null) {
  const n = x.length;
  if (n < 10) return { t: 0, se: null, lags: 0 };
  const L = lags ?? Math.floor(4 * (n / 100) ** (2 / 9));
  const m = mean(x);
  const e = x.map((v) => v - m);
  let s = e.reduce((a, v) => a + v * v, 0) / n;
  for (let l = 1; l <= L; l++) {
    let g = 0;
    for (let i = l; i < n; i++) g += e[i] * e[i - l];
    s += 2 * (1 - l / (L + 1)) * (g / n);
  }
  const se = Math.sqrt(Math.max(s, 0) / n);
  return { t: se > 0 ? m / se : 0, se, lags: L };
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Stationary block bootstrap (Politis & Romano, 1994) of a statistic over paired daily series. Blocks of mean
 * length `block` keep volatility clustering and autocorrelation together. Deterministic for a given seed.
 * series: array of equal-length arrays; stat: (resampled series...) => number. Returns { lo, hi, median, samples }.
 */
export function blockBootstrap(series, stat, opt = {}) {
  const { B = 400, block = 20, seed = 7, alpha = 0.05 } = opt;
  const n = series[0].length;
  const rand = rng(seed);
  const out = [];
  for (let b = 0; b < B; b++) {
    const idx = new Array(n);
    let i = Math.floor(rand() * n);
    for (let k = 0; k < n; k++) {
      idx[k] = i;
      i = rand() < 1 / block ? Math.floor(rand() * n) : (i + 1) % n;
    }
    out.push(stat(...series.map((s) => idx.map((j) => s[j]))));
  }
  out.sort((a, b) => a - b);
  const q = (p) => out[Math.min(out.length - 1, Math.max(0, Math.round(p * (out.length - 1))))];
  return { lo: q(alpha / 2), hi: q(1 - alpha / 2), median: q(0.5), samples: B };
}

/**
 * Probabilistic Sharpe Ratio (Bailey & López de Prado, 2012): the probability that the true Sharpe exceeds srStar,
 * given the observed per-period Sharpe, sample length, skewness and kurtosis of returns. Inputs are per period
 * (daily), not annualised.
 */
export function psr(r, srStar = 0) {
  const { mean: m, sd: s, skew, kurt } = moments(r);
  const n = r.length;
  if (!(s > 0) || n < 3) return 0.5;
  const sr = m / s;
  const denom = Math.sqrt(Math.max(1e-12, 1 - skew * sr + ((kurt - 1) / 4) * sr * sr));
  return normCdf(((sr - srStar) * Math.sqrt(n - 1)) / denom);
}

/**
 * Minimum Track Record Length (Bailey & López de Prado, 2012): how many periods of returns, with this Sharpe, skew
 * and kurtosis, are needed before we can say with `conf` confidence that the true Sharpe beats srStar.
 * n* = 1 + (1 − γ₃·SR + (γ₄ − 1)/4·SR²)·(z_conf / (SR − SR*))². Infinity when SR ≤ SR*.
 */
export function minTrackRecord(r, srStar = 0, conf = 0.95) {
  const { mean: m, sd: s, skew, kurt } = moments(r);
  if (!(s > 0)) return Infinity;
  const sr = m / s;
  if (sr <= srStar) return Infinity;
  return 1 + Math.max(1e-12, 1 - skew * sr + ((kurt - 1) / 4) * sr * sr) * (normInv(conf) / (sr - srStar)) ** 2;
}

/** The position size worth pointing at, or null: a green badge on a size that mostly fails would read as advice to try it. */
export function bestSize(sizes) {
  const ok = sizes.filter((z) => z.breach < 0.15 && z.pass >= 0.5);
  return ok.length ? ok.reduce((a, b) => (b.pass > a.pass ? b : a)) : null;
}

/**
 * Prop-firm challenge simulator. Replays the strategy's own daily returns (stationary block bootstrap, so streaks
 * and volatility clusters are kept) through a challenge: reach `target` total profit within `days` trading days,
 * without losing more than `maxDaily` in one day or falling more than `maxLoss` below the starting balance
 * (`drawdown: 'static'`) or below the highest balance so far (`'trailing'`). `consistency` (0–1, optional) also
 * requires that no single day made more than that share of the final profit. `size` scales every return
 * (1 = as given). Returns shares of paths that pass, breach, fail consistency or time out.
 */
export function challengeSim(r, opt = {}) {
  const { target = 0.10, maxDaily = 0.05, maxLoss = 0.10, days = 30, drawdown = 'static', consistency = null, size = 1, B = 2000, block = 10, seed = 23 } = opt;
  const n = r.length;
  if (n < 60) return null;
  const rand = rng(seed);
  let pass = 0, breach = 0, dailyBreach = 0, inconsistent = 0;
  const passDays = [];
  for (let b = 0; b < B; b++) {
    let eq = 1, peak = 1, best = 0, i = Math.floor(rand() * n), out = 'timeout';
    for (let d = 1; d <= days; d++) {
      const x = r[i] * size;
      i = rand() < 1 / block ? Math.floor(rand() * n) : (i + 1) % n;
      const before = eq; eq *= 1 + x;
      best = Math.max(best, eq - before);
      // Static: floor at start − maxLoss. Trailing: floor follows the highest balance by maxLoss (in starting-balance
      // terms) and locks at the starting balance once reached, the common prop-firm rule.
      const floor = drawdown === 'trailing' ? Math.min(peak, 1 + maxLoss) - maxLoss : 1 - maxLoss;
      if ((before - eq) / before >= maxDaily) { out = 'breach'; dailyBreach++; break; }
      if (eq <= floor) { out = 'breach'; break; }
      peak = Math.max(peak, eq);
      if (eq >= 1 + target) { out = consistency && best > consistency * (eq - 1) ? 'inconsistent' : 'pass'; if (out === 'pass') passDays.push(d); break; }
    }
    if (out === 'pass') pass++; else if (out === 'breach') breach++; else if (out === 'inconsistent') inconsistent++;
  }
  passDays.sort((a, b) => a - b);
  return { pass: pass / B, breach: breach / B, inconsistent: inconsistent / B, timeout: (B - pass - breach - inconsistent) / B, dailyBreach: dailyBreach / B,
    medianDaysToPass: passDays.length ? passDays[passDays.length >> 1] : null, rules: { target, maxDaily, maxLoss, days, drawdown, consistency, size }, samples: B };
}

/** The same challenge at several position sizes: shows the size at which pass odds stop rising and breaches take over.
 *  The same replays as challengeSim, so the row for size 1 says exactly what the main result says. */
export function challengeSizes(r, opt = {}, sizes = [0.5, 1, 1.5, 2]) {
  return sizes.map((size) => { const c = challengeSim(r, { ...opt, size }); return c && { size, pass: c.pass, breach: c.breach }; }).filter(Boolean);
}

/**
 * How deep could the worst fall have been? Replays the same returns in a different order (stationary block bootstrap,
 * so streaks stay together), at the same length, and records each replay's worst drawdown. The reported drawdown is
 * one draw from this range. Assumes the future resembles this record: it cannot contain a shock the record lacks.
 */
export function drawdownRange(r, { B = 500, block = 21, seed = 31 } = {}) {
  const n = r.length;
  if (n < 250) return null;
  const rand = rng(seed), worst = [];
  let eq = 1, peak = 1, actual = 0;
  for (const x of r) { eq *= 1 + x; peak = Math.max(peak, eq); actual = Math.max(actual, 1 - eq / peak); }
  if (!(actual > 0)) return null;
  for (let b = 0; b < B; b++) {
    let e = 1, pk = 1, m = 0, i = Math.floor(rand() * n);
    for (let t = 0; t < n; t++) {
      e *= 1 + r[i]; if (e > pk) pk = e; else if (1 - e / pk > m) m = 1 - e / pk;
      i = rand() < 1 / block ? Math.floor(rand() * n) : (i + 1) % n;
    }
    worst.push(m);
  }
  worst.sort((a, b) => a - b);
  const q = (p) => worst[Math.min(B - 1, Math.floor(p * B))];
  return { actual, low: q(0.05), median: q(0.5), high: q(0.95), deeper: worst.filter((m) => m > actual).length / B, replays: B };
}

/**
 * Haircut Sharpe ratio (Harvey & Liu 2015, "Backtesting", JPM), Bonferroni version: turn the annual Sharpe into a
 * t-statistic over `years`, raise its p-value for `trials` tests, and turn the adjusted p back into a Sharpe.
 * Returns { sharpe, haircut } where haircut is the share of the Sharpe removed (0–1).
 */
export function haircutSharpe(srAnnual, years, trials = 1) {
  if (!(srAnnual > 0) || !(years > 0)) return { sharpe: Math.min(0, srAnnual || 0), haircut: srAnnual > 0 ? 1 : 0 };
  const t = srAnnual * Math.sqrt(years);
  const p = 2 * (1 - normCdf(t));
  const pAdj = Math.min(1, Math.max(1, trials) * p);
  // A p-value that underflows to 0 means the evidence is overwhelming: the haircut is negligible.
  let tAdj = pAdj >= 1 ? 0 : pAdj <= 0 ? t : Math.min(t, normInv(1 - pAdj / 2));
  if (!Number.isFinite(tAdj)) tAdj = t; // numerical edge (p-values near 0): no meaningful haircut
  const sr = Math.min(srAnnual, Math.max(0, tAdj) / Math.sqrt(years)); // a haircut never raises the Sharpe
  return { sharpe: sr, haircut: 1 - sr / srAnnual };
}

/**
 * Deflated Sharpe Ratio (Bailey & López de Prado, 2014): PSR against the Sharpe you'd expect from the best of
 * `trials` strategies with no skill. srVar is the variance of the trials' per-period Sharpes; when unknown it
 * falls back to the sampling variance of a Sharpe estimate, 1/(n-1) (a conservative-for-small-n simplification).
 */
export function deflatedSharpe(r, trials = 1, srVar = null) {
  const n = r.length;
  const v = srVar ?? 1 / Math.max(1, n - 1);
  const N = Math.max(1, trials);
  const srStar = Math.sqrt(v) * bestOf(N);
  return { dsr: psr(r, srStar), srStarAnnual: srStar * Math.sqrt(PERIODS), trials: N };
}
/** The best of N draws of pure luck, on average, in standard errors. */
function bestOf(N) {
  const g = 0.5772156649; // Euler–Mascheroni
  return N > 1 ? (1 - g) * normInv(1 - 1 / N) + g * normInv(1 - 1 / (N * Math.E)) : 0;
}

/** The chance that one strategy with no edge, judged as the best of `trials`, still has a Deflated Sharpe of at least `level`. */
export function passByLuck(trials, level) {
  if (!(level > 0)) return 1;
  return level >= 1 ? 0 : 1 - normCdf(bestOf(Math.max(1, trials)) + normInv(level));
}

/**
 * How many versions could have been tried before luck explains the result? The number of tries is the one input only the
 * owner knows, so this turns the question around: `convincing` is the largest count whose Deflated Sharpe is still at
 * least 95%, `coinFlip` the largest still at 50% (0 = not even as the only try; `cap` = that many or more). null when
 * the returns show no gain to explain.
 */
export function triesRoom(r, cap = 1e6) {
  const at = (n) => deflatedSharpe(r, n).dsr, alone = at(1);
  if (!(alone > 0.5)) return null;
  const largest = (level) => {
    if (alone < level) return 0;
    if (at(cap) >= level) return cap;
    let lo = 1, hi = cap; // the Deflated Sharpe only falls as the tries go up
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (at(mid) >= level) lo = mid; else hi = mid; }
    return lo;
  };
  return { alone, convincing: largest(0.95), coinFlip: largest(0.5), cap };
}

/**
 * Evidence classification (Part 20). Transparent rules, applied in order, on the out-of-sample segment:
 * - Insufficient Evidence: under 1 year out of sample.
 * - Underperforming: out-of-sample excess return below 0, or worse drawdown AND worse Sharpe than the benchmark.
 * - Insufficient Evidence: ahead, but on fewer than 5 closed out-of-sample trades.
 * - Competitive: the 95% bootstrap interval for annual excess return includes 0.
 * - Promising: interval above 0, but DSR < 0.95 or no multi-stock robustness evidence.
 * - Robust Historical Outperformance: interval above 0, DSR ≥ 0.95, and beat the benchmark on at least 7 of 10 stocks.
 */
export function classifyEvidence(e) {
  const why = [];
  if (e.oosYears < 1) { why.push(`Only ${e.oosYears.toFixed(1)} years of unseen data (need 1+).`); return { label: 'Insufficient Evidence', key: 'insufficient', why }; }
  // Lagging is informative even with few trades: being out of a rising market is a real cost.
  // A gap that reads as 0.0%, or as the same Sharpe, is only the rounding of the file: it is not a difference.
  if (e.oosExcessAnnual < (e.oosBenchMaxDD > 0 ? -0.0005 : 0)) { why.push(`Lagged the benchmark by ${(e.oosExcessAnnual * -100).toFixed(1)}% a year out of sample.`); return { label: 'Underperforming', key: 'under', why }; }
  if (e.oosMaxDD > e.oosBenchMaxDD && e.oosSharpe < e.oosBenchSharpe - 0.005) { why.push('Deeper drawdown and lower Sharpe than the benchmark out of sample.'); return { label: 'Underperforming', key: 'under', why }; }
  // Beating it needs enough decisions to be more than a couple of lucky calls.
  if (e.active && e.oosTrades < 5) { why.push(`Ahead out of sample, but on only ${e.oosTrades} closed trades (need 5+).`); return { label: 'Insufficient Evidence', key: 'insufficient', why }; }
  if (!(e.excessCI.lo > 0)) { why.push(`95% interval for annual excess return is ${(e.excessCI.lo * 100).toFixed(1)}% to ${(e.excessCI.hi * 100).toFixed(1)}%, which includes zero.`); return { label: 'Competitive', key: 'competitive', why }; }
  why.push(`95% interval for annual excess return is above zero (${(e.excessCI.lo * 100).toFixed(1)}% to ${(e.excessCI.hi * 100).toFixed(1)}%).`);
  if (!(e.dsr >= 0.95) || e.robustShare == null || e.robustShare < 0.7) {
    if (!(e.dsr >= 0.95)) why.push(`Deflated Sharpe ${(e.dsr * 100).toFixed(0)}% after ${e.trials} trials (need 95%).`);
    if (e.robustShare == null) why.push('Not yet tested across 10 stocks.');
    else if (e.robustShare < 0.7) why.push(`Beat buy-and-hold on only ${Math.round(e.robustShare * 10)} of 10 stocks.`);
    return { label: 'Promising', key: 'promising', why };
  }
  why.push(`Deflated Sharpe ${(e.dsr * 100).toFixed(0)}% after ${e.trials} trials; beat buy-and-hold on ${Math.round(e.robustShare * 10)} of 10 stocks.`);
  return { label: 'Robust Historical Outperformance', key: 'robust', why };
}

/**
 * White's Reality Check (White 2000) for "the best of K strategies beats the benchmark", using the stationary
 * bootstrap. excess: K arrays of daily excess returns (strategy − benchmark) on the same dates.
 * Statistic V = max_k √n · mean_k; bootstrap V*_b = max_k √n · (mean*_k − mean_k); p = share of V*_b ≥ V.
 * A small p means the best strategy's lead is unlikely to be luck from trying K strategies.
 */
export function realityCheck(excess, opt = {}) {
  const { B = 500, block = 20, seed = 13 } = opt;
  const K = excess.length, n = Math.min(...excess.map((x) => x.length));
  if (!K || n < 40) return null;
  const xs = excess.map((x) => x.slice(-n));
  const means = xs.map((x) => mean(x));
  const best = means.reduce((bi, m, k) => (m > means[bi] ? k : bi), 0);
  const V = Math.sqrt(n) * means[best];
  const rand = rng(seed);
  let exceed = 0;
  for (let b = 0; b < B; b++) {
    const idx = new Array(n);
    let i = Math.floor(rand() * n);
    for (let t = 0; t < n; t++) { idx[t] = i; i = rand() < 1 / block ? Math.floor(rand() * n) : (i + 1) % n; }
    let vb = -Infinity;
    for (let k = 0; k < K; k++) {
      let s = 0;
      for (let t = 0; t < n; t++) s += xs[k][idx[t]];
      vb = Math.max(vb, Math.sqrt(n) * (s / n - means[k]));
    }
    if (vb >= V) exceed++;
  }
  return { best, bestMeanAnnual: means[best] * PERIODS, p: exceed / B, K, n, samples: B };
}

/**
 * Hansen's test for Superior Predictive Ability (Hansen 2005). Like White's Reality Check, but each variant's lead is
 * studentised, and clearly bad variants are left out of the null (they can no longer make the best look like luck).
 * excess: K arrays of excess returns. T = max(0, max_k √n·d̄_k/ω_k). Bootstrap with the consistent recentring
 * g_k = d̄_k · 1{√n·d̄_k/ω_k ≥ −√(2 ln ln n)}. Returns { p, T, K, n } (p = share of T*_b ≥ T).
 */
export function spaTest(excess, opt = {}) {
  const { B = 500, block = 20, seed = 17 } = opt;
  const K = excess.length, n = Math.min(...excess.map((x) => x.length));
  if (!K || n < 40) return null;
  const xs = excess.map((x) => x.slice(-n));
  const means = xs.map((x) => mean(x));
  const rand = rng(seed);
  const boots = Array.from({ length: K }, () => new Float64Array(B));
  for (let b = 0; b < B; b++) {
    const idx = new Array(n);
    let i = Math.floor(rand() * n);
    for (let t = 0; t < n; t++) { idx[t] = i; i = rand() < 1 / block ? Math.floor(rand() * n) : (i + 1) % n; }
    for (let k = 0; k < K; k++) { let s = 0; for (let t = 0; t < n; t++) s += xs[k][idx[t]]; boots[k][b] = Math.sqrt(n) * (s / n - means[k]); }
  }
  // ω_k: bootstrap standard deviation of √n·(d̄*_k − d̄_k).
  const omega = boots.map((z) => { let m = 0; for (const v of z) m += v; m /= B; let q = 0; for (const v of z) q += (v - m) ** 2; return Math.sqrt(q / Math.max(1, B - 1)) || 1e-12; });
  const T = Math.max(0, ...means.map((m, k) => (Math.sqrt(n) * m) / omega[k]));
  const thr = -Math.sqrt(2 * Math.log(Math.log(n)));
  const g = means.map((m, k) => ((Math.sqrt(n) * m) / omega[k] >= thr ? m : 0));
  let exceed = 0;
  for (let b = 0; b < B; b++) {
    let tb = 0;
    for (let k = 0; k < K; k++) tb = Math.max(tb, (boots[k][b] + Math.sqrt(n) * (means[k] - g[k])) / omega[k]);
    if (tb >= T) exceed++;
  }
  return { p: exceed / B, T, K, n, samples: B };
}

/**
 * The columns that are different candidates. The same trades at another size (1x, 2x) have the same Sharpe on every stretch, so ranking them
 * only measures the tie. Columns count as one when, scaled to equal size, they differ by under 0.5% of it; rounding stays below that.
 */
function candidates(M) {
  const N = M[0].length, size = Array.from({ length: N }, (_, j) => Math.sqrt(M.reduce((s, r) => s + r[j] * r[j], 0)) || 1), kept = [];
  const same = (i, j) => { let d = 0; for (const r of M) { d += (r[i] / size[i] - r[j] / size[j]) ** 2; if (d > 2e-5) return false; } return true; };
  for (let j = 0; j < N; j++) if (!kept.some((i) => same(i, j))) kept.push(j);
  return kept;
}
/**
 * Probability of Backtest Overfitting via combinatorially symmetric cross-validation (Bailey, Borwein,
 * López de Prado & Zhu 2017). M: T rows (periods) × N columns (variants) of returns. The rows are cut into S equal
 * blocks; for each way of choosing S/2 blocks as in-sample (all C(S, S/2) when ≤ maxCombos, else a seeded sample),
 * the in-sample best variant by Sharpe is ranked out of sample: ω = rank / (N + 1), λ = ln(ω / (1 − ω)).
 * PBO = share of λ ≤ 0 (the in-sample winner lands at or below the out-of-sample median).
 */
export function pbo(M, { S = 16, maxCombos = 1000, seed = 7 } = {}) {
  const T = M.length; let N = M[0]?.length || 0;
  if (N < 2 || T < S * 5) return null;
  const kept = candidates(M);
  if (kept.length < 2) return null; // one strategy at several sizes: nothing was picked
  if (kept.length < N) { M = M.map((r) => kept.map((j) => r[j])); N = kept.length; }
  if (S % 2) S -= 1;
  const size = Math.floor(T / S);
  const blocks = Array.from({ length: S }, (_, b) => [b * size, b === S - 1 ? T : (b + 1) * size]);
  // Per block and variant: sum, sum of squares and count, so each split's Sharpe is cheap.
  const agg = blocks.map(([a, b]) => {
    const s = new Array(N).fill(0), q = new Array(N).fill(0);
    for (let t = a; t < b; t++) for (let j = 0; j < N; j++) { const x = M[t][j]; s[j] += x; q[j] += x * x; }
    return { s, q, n: b - a };
  });
  const sharpeOf = (idx) => {
    const out = new Array(N);
    let n = 0; for (const k of idx) n += agg[k].n;
    for (let j = 0; j < N; j++) {
      let s = 0, q = 0; for (const k of idx) { s += agg[k].s[j]; q += agg[k].q[j]; }
      const m = s / n, v = q / n - m * m;
      out[j] = v > 0 ? m / Math.sqrt(v) : 0;
    }
    return out;
  };
  // Enumerate or sample half-splits.
  const half = S / 2, combos = [];
  const total = (() => { let c = 1; for (let i = 0; i < half; i++) c = (c * (S - i)) / (i + 1); return c; })();
  if (total <= maxCombos) {
    const rec = (start, pick) => { if (pick.length === half) { combos.push([...pick]); return; } for (let i = start; i < S; i++) { pick.push(i); rec(i + 1, pick); pick.pop(); } };
    rec(0, []);
  } else {
    let a = seed >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const seen = new Set();
    while (combos.length < maxCombos) {
      const idx = Array.from({ length: S }, (_, i) => i);
      for (let i = S - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      const pick = idx.slice(0, half).sort((x, y) => x - y), key = pick.join(',');
      if (!seen.has(key)) { seen.add(key); combos.push(pick); }
    }
  }
  const logits = [];
  for (const ins of combos) {
    const set = new Set(ins), oos = blocks.map((_, k) => k).filter((k) => !set.has(k));
    const isS = sharpeOf(ins), osS = sharpeOf(oos);
    let best = 0; for (let j = 1; j < N; j++) if (isS[j] > isS[best]) best = j;
    let below = 0; for (let j = 0; j < N; j++) if (osS[j] < osS[best]) below++;
    const omega = (below + 1) / (N + 1);
    logits.push(Math.log(omega / (1 - omega)));
  }
  return { pbo: logits.filter((l) => l <= 0).length / logits.length, logits, combos: combos.length, blocks: S, variants: N };
}
