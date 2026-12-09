// Runs a Compass backtest off the main thread with the exact engine the research scripts use.
import { trendPortfolio, fixedMix } from '../portfolio-trend.js';

self.onmessage = (e) => {
  const { id, series, opt, bench, cash } = e.data;
  try {
    const res = trendPortfolio(series, cash ? { ...opt, cash } : opt);
    const ids = Object.keys(series);
    const bw = bench === 'SPY' ? { SPY: 1 } : bench === 'ew' ? Object.fromEntries(ids.map((k) => [k, 1 / ids.length])) : { SPY: 0.6, IEF: 0.4 };
    const bres = fixedMix(Object.fromEntries(Object.keys(bw).filter((k) => series[k]).map((k) => [k, series[k]])), bw, { rebalance: 21, costBps: opt.costBps ?? 5 });
    self.postMessage({ id, ok: true, out: { dates: res.dates, ids: res.ids, curve: res.curve, weights: res.weights, start: res.start, trades: res.trades, turnoverPerYear: res.turnoverPerYear, bench: { dates: bres.dates, curve: bres.curve } } });
  } catch (err) { self.postMessage({ id, ok: false, error: String(err.message || err) }); }
};
