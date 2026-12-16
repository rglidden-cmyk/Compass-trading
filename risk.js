// Central risk and performance measures on equity curves and daily returns. Pure: no DOM.
// One source of truth: Strategy Lab, the counsel and the evidence classifier all call these.
// Conventions: daily simple returns, 252 trading days a year, no risk-free rate unless passed in.

export const PERIODS = 252;
export const mean = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0);
export function sd(x, ddof = 1) {
  if (x.length <= ddof) return 0;
  const m = mean(x);
  return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - ddof));
}

/** Daily simple returns from an equity curve. */
export const returnsOf = (curve) => curve.slice(1).map((v, i) => (curve[i] > 0 ? v / curve[i] - 1 : 0));

export const annVol = (r) => sd(r) * Math.sqrt(PERIODS);

/** Downside deviation below a minimum acceptable return (per period), annualised. Divides by all periods (Sortino's convention). */
export const downsideDev = (r, mar = 0) => Math.sqrt(r.reduce((a, x) => a + Math.min(0, x - mar) ** 2, 0) / Math.max(1, r.length)) * Math.sqrt(PERIODS);

export const sharpe = (r, rf = 0) => { const s = sd(r); return s > 0 ? ((mean(r) - rf / PERIODS) / s) * Math.sqrt(PERIODS) : 0; };

/** Worst peak-to-trough fall, where it happened, and how long the recovery to the old peak took (null if never). */
export function drawdown(curve) {
  let peak = curve[0], peakI = 0, maxDD = 0, ddPeak = 0, ddTrough = 0;
  const series = curve.map((v, i) => { if (v > peak) { peak = v; peakI = i; } const dd = peak > 0 ? 1 - v / peak : 0; if (dd > maxDD) { maxDD = dd; ddPeak = peakI; ddTrough = i; } return dd; });
  let recovery = null;
  for (let i = ddTrough; i < curve.length; i++) if (curve[i] >= curve[ddPeak]) { recovery = i; break; }
  const longest = (() => { let best = 0, start = 0; for (let i = 0; i < series.length; i++) { if (series[i] === 0) start = i; else best = Math.max(best, i - start); } return best; })();
  return { maxDD, peak: ddPeak, trough: ddTrough, recovery, recoveryDays: recovery == null ? null : recovery - ddTrough, longestUnderwater: longest, series };
}

/** Ulcer index: root-mean-square drawdown in percent. Penalises deep and long drawdowns. */
export const ulcer = (curve) => { const s = drawdown(curve).series; return Math.sqrt(mean(s.map((d) => (d * 100) ** 2))); };

function quantile(x, q) {
  const s = [...x].sort((a, b) => a - b);
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s.length ? s[lo] + (s[hi] - s[lo]) * (pos - lo) : 0;
}
/** Historical one-day Value at Risk at confidence a (a positive number = a loss). */
export const valueAtRisk = (r, a = 0.95) => -quantile(r, 1 - a);
/** Expected shortfall (CVaR): the average loss on the days beyond VaR. */
export function expectedShortfall(r, a = 0.95) {
  const q = quantile(r, 1 - a);
  const tail = r.filter((x) => x <= q);
  return tail.length ? -mean(tail) : 0;
}

/** Benchmark-relative measures on aligned daily returns. */
export function relative(r, b) {
  const n = Math.min(r.length, b.length);
  const rr = n ? r.slice(-n) : [], bb = n ? b.slice(-n) : []; // slice(-0) would keep everything
  const active = rr.map((x, i) => x - bb[i]);
  const te = annVol(active);
  const up = rr.filter((_, i) => bb[i] > 0), upB = bb.filter((x) => x > 0);
  const dn = rr.filter((_, i) => bb[i] < 0), dnB = bb.filter((x) => x < 0);
  const vb = sd(bb) ** 2;
  const mr = mean(rr), mb = mean(bb);
  const cov = n > 1 ? rr.reduce((a, x, i) => a + (x - mr) * (bb[i] - mb), 0) / (n - 1) : 0;
  const beta = vb > 0 ? cov / vb : null;
  return {
    trackingError: te,
    informationRatio: te > 0 ? (mean(active) * PERIODS) / te : 0,
    upsideCapture: upB.length && mean(upB) !== 0 ? mean(up) / mean(upB) : null,
    downsideCapture: dnB.length && mean(dnB) !== 0 ? mean(dn) / mean(dnB) : null,
    beta,
    alphaAnnual: beta == null ? null : (mean(rr) - beta * mean(bb)) * PERIODS, // CAPM-style, rf = 0: not factor-adjusted alpha
    correlation: vb > 0 && sd(rr) > 0 ? cov / (sd(rr) * sd(bb)) : null,
  };
}

/** Annual turnover from backtest trades: traded value as a share of the account, per year. */
export function turnover(trades, years) {
  const traded = trades.reduce((a, t) => a + (t.frac ?? 1), 0);
  return years > 0 ? traded / years : null;
}

/** Everything at once for one strategy curve against its benchmark curve over [a, b]. */
export function riskReport(curve, bench, a = 0, b = curve.length - 1, trades = [], years = null) {
  const seg = curve.slice(a, b + 1), bseg = bench.slice(a, b + 1);
  const r = returnsOf(seg), rb = returnsOf(bseg);
  const dd = drawdown(seg), bdd = drawdown(bseg);
  const yrs = years ?? r.length / PERIODS;
  return {
    days: r.length, years: yrs,
    vol: annVol(r), downsideDev: downsideDev(r), sharpe: sharpe(r),
    var95: valueAtRisk(r), es95: expectedShortfall(r), ulcer: ulcer(seg),
    maxDD: dd.maxDD, recoveryDays: dd.recoveryDays, longestUnderwater: dd.longestUnderwater,
    benchMaxDD: bdd.maxDD, relativeMaxDD: dd.maxDD - bdd.maxDD,
    turnover: turnover(trades.filter((t) => t.i >= a && t.i <= b), yrs),
    ...relative(r, rb),
  };
}
