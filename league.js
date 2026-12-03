// Quant League: Quant v3 (or any challenger) against 10 published quant playbooks, on the same bars and costs.
//
// For every symbol, each rival and the challenger are backtested with the same costs. They are compared only
// on a common window (the latest warm-up of any of them), and judged only on the last `holdout` share of it.
// Per rival, the statistic is the mean, across symbols, of the challenger's annualised Sharpe minus the rival's.
// A paired stationary block bootstrap (same resampled days for both) gives a one-sided p-value for "the
// challenger's Sharpe is higher". Holm's step-down correction then controls the error of 10 comparisons at once.
// A rival counts as beaten only when its corrected p-value is under alpha. "Ahead" without that is luck-compatible.
import { backtest } from './strategies.js';

export const RIVALS = [
  { key: 'tsmom', who: 'Moskowitz, Ooi and Pedersen (2012)', style: '12-month time-series momentum' },
  { key: 'faber', who: 'Faber (2007)', style: '10-month moving-average timing' },
  { key: 'donchian', who: 'Dennis and Eckhardt (Turtles)', style: '20/10-day channel breakout' },
  { key: 'high52', who: 'George and Hwang (2004)', style: '52-week high breakout' },
  { key: 'smaCross', who: 'Classic 50/200 golden cross', style: 'moving-average crossover' },
  { key: 'macd', who: 'Appel', style: 'MACD crossover' },
  { key: 'adxTrend', who: 'Wilder', style: 'ADX trend strength' },
  { key: 'keltner', who: 'Keltner / Raschke', style: 'volatility channel breakout' },
  { key: 'rsi2', who: 'Connors', style: 'RSI-2 dip buying in an uptrend' },
  { key: 'bollinger', who: 'Bollinger', style: 'band mean reversion' },
];

const YEAR = 252;
const mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
function sharpe(r) {
  const m = mean(r);
  const v = r.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, r.length - 1);
  return v > 0 ? (m / Math.sqrt(v)) * Math.sqrt(YEAR) : 0;
}
function maxDD(r) {
  let eq = 1, peak = 1, dd = 0;
  for (const x of r) { eq *= 1 + x; peak = Math.max(peak, eq); dd = Math.max(dd, 1 - eq / peak); }
  return dd;
}
const cagr = (r) => (r.length ? (r.reduce((e, x) => e * (1 + x), 1)) ** (YEAR / r.length) - 1 : 0);
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const returnsOf = (curve, from, to) => { const r = []; for (let i = from + 1; i <= to; i++) r.push(curve[i] / curve[i - 1] - 1); return r; };

/** Holm step-down adjusted p-values (same order as the input). */
export function holm(ps) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(ps.length);
  let run = 0;
  order.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, (ps.length - k) * p)); out[i] = run; });
  return out;
}

/**
 * One-sided paired bootstrap p-value that mean_s(Sharpe(a_s) − Sharpe(b_s)) > 0.
 * pairs: [{ a: number[], b: number[] }] per symbol, a and b aligned by day.
 */
export function pairedSharpeTest(pairs, opt = {}) {
  const { B = 400, block = 20, seed = 11 } = opt;
  const obs = mean(pairs.map(({ a, b }) => sharpe(a) - sharpe(b)));
  const rand = rng(seed);
  // Centre each symbol's difference at zero (null hypothesis) by resampling and subtracting the observed value.
  let atLeast = 0;
  for (let k = 0; k < B; k++) {
    let s = 0;
    for (const { a, b } of pairs) {
      const n = a.length, ra = new Array(n), rb = new Array(n);
      let i = Math.floor(rand() * n);
      for (let t = 0; t < n; t++) { ra[t] = a[i]; rb[t] = b[i]; i = rand() < 1 / block ? Math.floor(rand() * n) : (i + 1) % n; }
      s += sharpe(ra) - sharpe(rb) - (sharpe(a) - sharpe(b));
    }
    if (s / pairs.length >= obs) atLeast++;
  }
  return { diff: obs, p: (atLeast + 1) / (B + 1) };
}

/**
 * Runs the league. data: [{ symbol, bars }]. Options: challenger (strategy key, default quantEnsemble),
 * params, costBps (default 5), holdout (share judged, default 0.3), alpha (default 0.05), B (bootstrap draws).
 */
export function runLeague(data, opt = {}) {
  const challenger = opt.challenger || 'quantEnsemble';
  const holdout = opt.holdout ?? 0.3, alpha = opt.alpha ?? 0.05, costBps = opt.costBps ?? 5;
  const keys = [challenger, ...RIVALS.map((r) => r.key), 'buyhold'];
  const perSymbol = [];
  for (const { symbol, bars } of data) {
    if (!bars || bars.length < 600) continue;
    const runs = Object.fromEntries(keys.map((k) => [k, backtest(bars, k, k === challenger ? opt.params || {} : {}, { costBps })]));
    const from = Math.max(...keys.map((k) => runs[k].start));
    const to = bars.length - 1;
    const cut = from + Math.floor((to - from) * (1 - holdout));
    if (to - cut < 120) continue;
    const series = Object.fromEntries(keys.map((k) => [k, returnsOf(runs[k].curve, cut, to)]));
    perSymbol.push({ symbol, from: bars[cut].t.slice(0, 10), to: bars[to].t.slice(0, 10), days: to - cut, series, trades: runs[challenger].metrics.trades });
  }
  if (!perSymbol.length) return { ok: false, reason: 'Need at least one symbol with 600+ daily bars.' };

  const score = (k) => {
    const sh = perSymbol.map((s) => sharpe(s.series[k]));
    return { sharpe: mean(sh), cagr: mean(perSymbol.map((s) => cagr(s.series[k]))), maxDD: mean(perSymbol.map((s) => maxDD(s.series[k]))) };
  };
  const me = score(challenger);
  const rows = RIVALS.map((r, idx) => {
    const t = pairedSharpeTest(perSymbol.map((s) => ({ a: s.series[challenger], b: s.series[r.key] })), { B: opt.B ?? 400, seed: 101 + idx });
    const wins = perSymbol.filter((s) => sharpe(s.series[challenger]) > sharpe(s.series[r.key])).length;
    return { ...r, ...score(r.key), diff: t.diff, p: t.p, wins };
  });
  const adj = holm(rows.map((r) => r.p));
  rows.forEach((r, i) => {
    r.pHolm = adj[i];
    r.verdict = r.diff > 0 && r.pHolm < alpha ? 'beaten' : r.diff > 0 ? 'ahead (not significant)' : 'behind';
  });
  rows.sort((a, b) => b.diff - a.diff);
  const beaten = rows.filter((r) => r.verdict === 'beaten').length;
  const ahead = rows.filter((r) => r.diff > 0).length;
  const bh = score('buyhold');
  const bhTest = pairedSharpeTest(perSymbol.map((s) => ({ a: s.series[challenger], b: s.series.buyhold })), { B: opt.B ?? 400, seed: 97 });
  return {
    ok: true, challenger, symbols: perSymbol.map((s) => ({ symbol: s.symbol, from: s.from, to: s.to, days: s.days })),
    holdout, alpha, costBps, me, rows, beaten, ahead, total: rows.length,
    buyhold: { ...bh, diff: bhTest.diff, p: bhTest.p },
    headline: `Beats ${beaten} of ${rows.length} rival playbooks with significance (Holm, α=${alpha}); ahead of ${ahead} on mean holdout Sharpe.`,
  };
}

export function formatLeague(L, { demo = false } = {}) {
  if (!L.ok) return L.reason;
  const f = (x, d = 2) => (x == null ? '—' : x.toFixed(d));
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const lines = [];
  lines.push(`QUANT LEAGUE: ${L.challenger} vs 10 published playbooks`);
  lines.push(`${L.symbols.length} symbols, judged on the last ${Math.round(L.holdout * 100)}% of each (${L.symbols[0].from} to ${L.symbols[0].to} for ${L.symbols[0].symbol}), ${L.costBps} bps per side.`);
  if (demo) lines.push('DATA: DEMO (simulated random walk). No real edge can exist here, so this only shows the plumbing works.');
  lines.push('');
  lines.push(`${'Rival'.padEnd(36)}${'Sharpe'.padStart(8)}${'CAGR'.padStart(8)}${'MaxDD'.padStart(8)}${'ΔSharpe'.padStart(9)}${'Wins'.padStart(6)}${'p(Holm)'.padStart(9)}  Verdict`);
  lines.push(`${`${L.challenger} (challenger)`.padEnd(36)}${f(L.me.sharpe).padStart(8)}${pct(L.me.cagr).padStart(8)}${pct(L.me.maxDD).padStart(8)}`);
  for (const r of L.rows) {
    lines.push(`${`${r.who.slice(0, 22)}: ${r.key}`.slice(0, 35).padEnd(36)}${f(r.sharpe).padStart(8)}${pct(r.cagr).padStart(8)}${pct(r.maxDD).padStart(8)}${((r.diff >= 0 ? '+' : '') + f(r.diff)).padStart(9)}${`${r.wins}/${L.symbols.length}`.padStart(6)}${f(r.pHolm, 3).padStart(9)}  ${r.verdict}`);
  }
  lines.push(`${'Buy and hold (market)'.padEnd(36)}${f(L.buyhold.sharpe).padStart(8)}${pct(L.buyhold.cagr).padStart(8)}${pct(L.buyhold.maxDD).padStart(8)}${((L.buyhold.diff >= 0 ? '+' : '') + f(L.buyhold.diff)).padStart(9)}${''.padStart(6)}${f(L.buyhold.p, 3).padStart(9)}  (context, not counted)`);
  lines.push('');
  lines.push(L.headline);
  lines.push('Past results do not predict future results. Paper trading only.');
  return lines.join('\n');
}
