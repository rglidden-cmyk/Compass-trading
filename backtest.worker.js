// Runs Strategy Lab backtests and the counsel's quant read off the main thread so the page never freezes on 10 years of data.
import { parseReturnsCsv, evidenceReport } from './validate.js';
import { backtest, splitTest, optimize } from './strategies.js';
import { counsel } from './counsel.js';
import { evaluate, evaluatePortfolio, alignCurve } from './evaluate.js';
import { portfolioBacktest, alignSeries, correlationMatrix } from './portfolio.js';
import { checkDailyBars } from './dataquality.js';
import { riskReport } from './risk.js';
import { regimeReport } from './regime.js';

/** The work itself, shared with the main-thread fallback. */
export function runJob(job) {
  if (job.type === 'run') {
    const short = 'Not enough history for these settings. Choose a longer period or shorter averages.';
    let res;
    try { res = backtest(job.bars, job.key, job.params, job.opt); } catch (e) { throw e instanceof TypeError ? new Error(short) : e; }
    if (res.start >= job.bars.length - 20) throw new Error(short);
    const split = splitTest(job.bars, res);
    return { res, split, evaluation: evaluate(job.bars, res, split, { trials: job.trials, robustShare: job.robustShare, costBps: job.opt?.costBps ?? 5 }), quality: checkDailyBars(job.bars) };
  }
  if (job.type === 'multi') {
    return {
      rows: job.list.map(({ s, bars, err }) => {
        if (err || !bars) return { s, err: true };
        try { const r = backtest(bars, job.key, job.params, job.opt); return { s, m: r.metrics, h: r.bhMetrics }; } catch { return { s, err: true }; }
      }),
    };
  }
  if (job.type === 'optimize') return optimize(job.bars, job.key, job.opt);
  if (job.type === 'counsel') return counsel(job.bars, job.opt);
  if (job.type === 'portfolio') {
    const list = job.list.filter((x) => !x.err && x.bars?.length);
    const quality = Object.fromEntries(list.map((x) => [x.s, checkDailyBars(x.bars).severity]));
    const usable = list.filter((x) => quality[x.s] !== 'fail');
    const p = portfolioBacktest(usable, job.cfg);
    // Benchmarks on the same dates: SPY bought at the first rebalance open, and the equal-weight universe.
    const spy = portfolioBacktest([{ s: 'SPY', bars: job.bench }], { ...job.cfg, select: 'all', weighting: 'equal', maxWeight: 1, maxSector: 1, rebalance: 1e9 });
    const spyCurve = alignCurve(spy.dates, spy.curve, p.dates, p.start);
    const ew = portfolioBacktest(usable, { ...job.cfg, select: 'all', weighting: 'equal', maxWeight: 1, maxSector: 1 });
    const ewCurve = alignCurve(ew.dates, ew.curve, p.dates, p.start);
    const ev = evaluatePortfolio(p, spyCurve, { trials: job.trials });
    const evEW = evaluatePortfolio({ ...ew, curve: ewCurve, start: p.start, dates: p.dates }, spyCurve, { trials: 1 });
    const A = alignSeries(usable);
    return {
      dates: p.dates, start: p.start, curve: p.curve, spy: spyCurve, ew: ewCurve, exposure: p.exposure, rebalances: p.rebalances.slice(-12), rebalanceCount: p.rebalances.length,
      turnover: p.turnover, costPaid: p.costPaid, gaps: p.gaps, quality, dropped: list.filter((x) => quality[x.s] === 'fail').map((x) => x.s),
      evaluation: ev, ewEvaluation: { full: evEW.full, oos: evEW.oos }, spyReport: riskReport(spyCurve, spyCurve, p.start, spyCurve.length - 1), syms: A.syms, corr: correlationMatrix(A), config: p.config,
    };
  }
  if (job.type === 'regime') return regimeReport(job.bars, job.universe || []);
  if (job.type === 'evidence') return evidenceReport(parseReturnsCsv(job.text), job.opt || {});
  if (job.type === 'scan') {
    return job.list.map(({ s, bars, err }) => {
      if (err || !bars) return { s, err: true };
      const r = counsel(bars, { ...job.opt, track: false });
      if (!r) return { s, err: true };
      return { s, score: r.score, stance: r.stance, factors: Object.fromEntries(Object.entries(r.factors).map(([k, v]) => [k, v.score])), mlProb: r.ml?.prob ?? null, mlSkill: r.ml?.skill ?? null,
        regime: r.regime, composite: r.composite?.score ?? null, ensemble: r.ensemble?.count ?? null, poll: r.poll ? [r.poll.longCount, r.poll.total] : null,
        price: r.metrics.price, mom: r.metrics.mom12_1Pct, vol: r.metrics.vol20Pct, ret1M: r.metrics.ret1MPct, shares: r.plan?.shares ?? 0, stop: r.plan?.stop ?? null, chart: r.chart.slice(-63).map((x) => x.c) };
    });
  }
  throw new Error('Unknown job');
}

if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = (e) => {
    const { id, job } = e.data;
    try { self.postMessage({ id, ok: true, out: runJob(job) }); } catch (err) { self.postMessage({ id, ok: false, error: err.message }); }
  };
}
