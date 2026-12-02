// Browser storage for the experiment registry and the counsel call log (kept out of the main saved state).
import { addExperiment, experimentRecord, logCall, hash } from '../experiments.js';

const EXP = 'compass-experiments-v1', CALLS = 'compass-calls-v1';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export const experiments = () => read(EXP);
export const clearExperiments = () => write(EXP, []);
export const replaceExperiments = (list) => write(EXP, list);
export function recordExperiment(args) {
  const rec = experimentRecord(args);
  write(EXP, addExperiment(read(EXP), rec));
  return rec;
}
export const calls = () => read(CALLS);
export const clearCalls = () => write(CALLS, []);
export function recordCall(c) { write(CALLS, logCall(read(CALLS), c)); }

/** Record arguments for a Strategy Lab run (shared by the lab and the research log's re-run). */
export function backtestArgs({ sym, key, params, range, opt, robustShare, d, out }) {
  const { res, evaluation, quality } = out;
  return {
    kind: 'backtest', subject: sym, config: { strategy: key, params, range, opt, robustShare },
    data: { provider: d.provenance?.provider || (d.demo ? 'demo' : 'unknown'), kind: d.demo ? 'simulated' : 'historical', from: d.bars[0]?.t.slice(0, 10), to: d.bars.at(-1)?.t.slice(0, 10), bars: d.bars.length, quality: quality?.severity },
    results: { evidence: evaluation.evidence.label, totalPct: res.metrics.totalPct, bhTotalPct: res.bhMetrics.totalPct, sharpe: res.metrics.sharpe, maxDDPct: res.metrics.maxDDPct, trades: res.metrics.trades, oosExcessAnnual: evaluation.stats.excessAnnual, dsr: evaluation.stats.dsr },
  };
}

/** Record arguments for a Portfolio Lab run. */
export function portfolioArgs({ cfg, syms, subject, list, spy, r }) {
  const demo = list.some((x) => x.demo) || spy.demo;
  return {
    kind: 'portfolio', subject, config: { ...cfg, syms },
    data: { provider: spy.provenance?.provider || (demo ? 'demo' : 'unknown'), kind: demo ? 'simulated' : 'historical', from: r.dates[0], to: r.dates.at(-1), bars: list.reduce((a, x) => a + (x.bars?.length || 0), 0), quality: Object.values(r.quality).includes('warn') ? 'warn' : 'ok' },
    results: { evidence: r.evaluation.evidence.label, totalPct: (r.curve.at(-1) / r.curve[r.start] - 1) * 100, bhTotalPct: (r.spy.at(-1) / r.spy[r.start] - 1) * 100, sharpe: r.evaluation.full.sharpe, maxDDPct: r.evaluation.full.maxDD * 100, turnover: r.turnover, oosExcessAnnual: r.evaluation.stats.excessAnnual, dsr: r.evaluation.stats.dsr },
  };
}

/** Record arguments for an evidence report on user-supplied returns. The returns are not stored, only a fingerprint. */
export function evidenceArgs(rep, text) {
  const m = rep.meta, s = rep.stats;
  return {
    kind: 'evidence', subject: m.strategy,
    config: { trials: m.trials, holdout: m.holdoutDeclared ? m.holdoutStart : null, benchmark: m.benchmark, variants: m.variants, frequency: m.frequency },
    data: { provider: `file ${hash(text)}`, kind: 'user-supplied', from: m.from, to: m.to, bars: m.returns, quality: rep.warnings.length ? 'warn' : 'ok' },
    results: { evidence: rep.evidence.label, totalPct: (rep.curve.strategy.at(-1) / 10000 - 1) * 100, bhTotalPct: (rep.curve.benchmark.at(-1) / 10000 - 1) * 100, sharpe: rep.full.sharpe, maxDDPct: rep.full.maxDD * 100, oosExcessAnnual: s.excessAnnual, dsr: s.dsr },
  };
}
