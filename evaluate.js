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
    stats: { excessAnnual, excessCI: ci, neweyWest: nw, psr: psr(r), dsr: ds.dsr, srStarAnnual: ds.srStarAnnual, trials, oosTrades, oosDays: r.length },
    evidence,
  };
}

function sharpeOf(r) {
  const m = mean(r);
  const s = Math.sqrt(r.reduce((x, v) => x + (v - m) ** 2, 0) / Math.max(1, r.length - 1));
  return s > 0 ? (m / s) * Math.sqrt(PERIODS) : 0;
}
