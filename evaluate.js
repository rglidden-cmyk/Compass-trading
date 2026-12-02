// Strategy evaluation: risk report, statistical tests and the evidence classification for one backtest.
// Pure: no DOM. Runs in the backtest worker so the page stays responsive.
import { riskReport, returnsOf, PERIODS, mean } from './risk.js';
import { neweyWestT, blockBootstrap, psr, deflatedSharpe, classifyEvidence } from './stats.js';
import { STRATEGIES } from './strategies.js';

/** How many strategies a Strategy Lab user can try: the multiple-testing count for the Deflated Sharpe. */
export const DEFAULT_TRIALS = Object.keys(STRATEGIES).filter((k) => k !== 'custom').length;

/**
 * res: a backtest result; split: its splitTest. opt: { trials, robustShare (0..1 from the 10-stock test), seed }.
 * The out-of-sample segment is the last 30% (split.splitDate onward). Excess = strategy daily return − benchmark daily return.
 */
export function evaluate(bars, res, split, opt = {}) {
  const trials = opt.trials ?? DEFAULT_TRIALS;
  const a = res.start, b = bars.length - 1;
  const mid = bars.findIndex((x) => x.t.slice(0, 10) === split.splitDate);
  const m = mid > a ? mid : a + Math.floor((b - a) * 0.7);
  const full = riskReport(res.curve, res.bh, a, b, res.trades);
  const oos = riskReport(res.curve, res.bh, m, b, res.trades);
  const r = returnsOf(res.curve.slice(m, b + 1)), rb = returnsOf(res.bh.slice(m, b + 1));
  const active = r.map((x, i) => x - rb[i]);
  const excessAnnual = mean(active) * PERIODS;
  const ci = active.length >= 40 ? blockBootstrap([active], (x) => mean(x) * PERIODS, { seed: opt.seed ?? 11 }) : { lo: -Infinity, hi: Infinity, median: excessAnnual };
  const nw = neweyWestT(active);
  const ds = deflatedSharpe(r, trials);
  const isBuyHold = res.key === 'buyhold';
  const oosTrades = res.trades.filter((t) => t.side === 'sell' && t.i >= m).length;
  const evidence = isBuyHold
    ? { label: 'Benchmark', key: 'benchmark', why: ['Buy-and-hold is the benchmark itself.'] }
    : classifyEvidence({
      oosYears: oos.years, active: true, oosTrades, oosExcessAnnual: excessAnnual, oosMaxDD: oos.maxDD, oosBenchMaxDD: oos.benchMaxDD,
      oosSharpe: oos.sharpe, oosBenchSharpe: sharpeOf(rb), excessCI: ci, dsr: ds.dsr, trials, robustShare: opt.robustShare ?? null,
    });
  return {
    full, oos, splitDate: split.splitDate,
    stats: { excessAnnual, excessCI: ci, neweyWest: nw, psr: psr(r), dsr: ds.dsr, srStarAnnual: ds.srStarAnnual, trials, oosTrades, oosDays: r.length, breakevenCostBps: breakeven(excessAnnual, oos.turnover, opt.costBps ?? res.costBps) },
    evidence,
  };
}

function sharpeOf(r) {
  const m = mean(r);
  const s = Math.sqrt(r.reduce((x, v) => x + (v - m) ** 2, 0) / Math.max(1, r.length - 1));
  return s > 0 ? (m / s) * Math.sqrt(PERIODS) : 0;
}

/**
 * Evaluate a portfolio backtest against a benchmark curve on the same dates (both from portfolioBacktest).
 * Robustness for a portfolio = share of complete calendar years in which it beat the benchmark (needs 7 in 10).
 * trials = number of selection × weighting combinations a user can try in Portfolio Lab.
 */
export function evaluatePortfolio(p, bench, opt = {}) {
  const trials = opt.trials ?? 20;
  const a = p.start, b = p.curve.length - 1;
  const m = a + Math.floor((b - a) * 0.7);
  const fakeTrades = [];
  const full = riskReport(p.curve, bench, a, b, fakeTrades, (b - a) / PERIODS);
  const oos = riskReport(p.curve, bench, m, b, fakeTrades, (b - m) / PERIODS);
  full.turnover = p.turnover;
  const r = returnsOf(p.curve.slice(m, b + 1)), rb = returnsOf(bench.slice(m, b + 1));
  const active = r.map((x, i) => x - rb[i]);
  const excessAnnual = mean(active) * PERIODS;
  const ci = active.length >= 40 ? blockBootstrap([active], (x) => mean(x) * PERIODS, { seed: opt.seed ?? 11 }) : { lo: -Infinity, hi: Infinity, median: excessAnnual };
  const ds = deflatedSharpe(r, trials);
  const years = yearly(p.dates, p.curve, bench, a);
  const complete = years.filter((y) => y.complete);
  const robustShare = complete.length >= 3 ? complete.filter((y) => y.ret > y.bench).length / complete.length : null;
  const evidence = classifyEvidence({
    oosYears: oos.years, active: true, oosTrades: p.rebalances.filter((x) => x.date >= p.dates[m]).length, oosExcessAnnual: excessAnnual,
    oosMaxDD: oos.maxDD, oosBenchMaxDD: oos.benchMaxDD, oosSharpe: oos.sharpe, oosBenchSharpe: sharpeOf(rb), excessCI: ci, dsr: ds.dsr, trials, robustShare,
  });
  return { full, oos, splitDate: p.dates[m], years, robustShare, stats: { excessAnnual, excessCI: ci, neweyWest: neweyWestT(active), psr: psr(r), dsr: ds.dsr, trials, breakevenCostBps: breakeven(excessAnnual, p.turnover, p.config?.costBps) }, evidence };
}

/** Calendar-year returns of a curve and its benchmark from index `a`. A year is complete if it has 240+ days. */
export function yearly(dates, curve, bench, a = 0) {
  const out = [];
  let y = null, s = a, n = 0;
  for (let i = a; i < dates.length; i++) {
    const yr = dates[i].slice(0, 4);
    if (yr !== y) {
      if (y) out.push({ year: y, ret: curve[i - 1] / curve[s] - 1, bench: bench[i - 1] / bench[s] - 1, complete: n >= 240 });
      y = yr; s = Math.max(a, i - 1); n = 0;
    }
    n++;
  }
  if (y) out.push({ year: y, ret: curve.at(-1) / curve[s] - 1, bench: bench.at(-1) / bench[s] - 1, complete: n >= 240 });
  return out;
}

/** Map a benchmark curve onto other dates (last known value carried forward), rebased to 10,000 at `start`. */
export function alignCurve(fromDates, fromCurve, toDates, start = 0) {
  const map = new Map(fromDates.map((d, i) => [d, fromCurve[i]]));
  let last = null;
  const out = toDates.map((d) => { const v = map.get(d); if (v != null) last = v; return last; });
  const firstVal = out.find((v) => v != null) ?? 10000;
  const filled = out.map((v) => v ?? firstVal);
  const base = filled[start];
  return filled.map((v, i) => (i < start ? 10000 : (v / base) * 10000));
}

/**
 * Cost per trade (bps, each side) at which the out-of-sample excess return would fall to zero, given the
 * turnover: current cost + excess ÷ turnover. Null when the strategy is behind already or barely trades.
 *
 * Accepts either a number (legacy costBps) or an object { spreadBps, impactBps }.
 * When object is provided, total cost = spreadBps + impactBps.
 */
export function breakeven(excessAnnual, turnoverPerYear, costBps = 5) {
  if (!(excessAnnual > 0) || !(turnoverPerYear > 0.05)) return null;

  // Support both legacy number and new object format { spreadBps, impactBps }
  let totalCostBps;
  if (typeof costBps === 'object' && costBps !== null) {
    const { spreadBps = 0, impactBps = 0 } = costBps;
    totalCostBps = spreadBps + impactBps;
  } else {
    totalCostBps = costBps ?? 5;
  }

  return totalCostBps + (excessAnnual / turnoverPerYear) * 1e4;
}
