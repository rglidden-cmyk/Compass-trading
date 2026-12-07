#!/usr/bin/env node
// Experiment A-001 (docs/research/EXPERIMENTS.md): how much of the champion's result depends on which days it happens
// to rebalance, and what a tranched champion does. TRAINING-ERA data only (Tiingo, to 2023-12-31), so the holdout
// years stay unseen.
//   npm run timing-luck
// Q1: the champion's frozen settings with the rebalance days shifted by 0..20 days. Diagnostic: chooses nothing.
// Q2: the same settings with 4 tranches (offsets 0, 5, 11, 16), against offset 0 and the median offset.
// Writes nothing. Prices stay in memory (provider terms restrict redistribution).
import { fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, fixedMix, summarize } from '../portfolio-trend.js';

const TO = '2023-12-31';
if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run this.'); process.exit(2); }
const uni = loadJson('research/universe.json', null);
const judged = loadJson('research/holdouts.json', { runs: [] }).runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };

const day = (t) => String(t).slice(0, 10);
const { data } = await fetchTiingo(uni.symbols, { log: (m) => console.error(m) });
const series = Object.fromEntries(data.map((d) => [d.symbol, d.bars.filter((b) => day(b.t) <= TO)]).filter(([, b]) => b.length > 900));
const n = Object.keys(series).length;
if (n < 15) { console.error(`Only ${n} funds loaded; need at least 15.`); process.exit(2); }

// Every book is measured on the same dates: from the day the last tranche (offset 20) is invested.
const runs = Array.from({ length: 21 }, (_, phase) => ({ phase, res: trendPortfolio(series, { ...champ, phase }) }));
const tr = trendPortfolio(series, { ...champ, tranches: 4 });
const from = Math.max(tr.start, ...runs.map((x) => x.res.start));
const rets = (curve) => { const r = []; for (let t = from + 1; t < curve.length; t++) r.push(curve[t] / curve[t - 1] - 1); return r; };
const ew = fixedMix(series, Object.fromEntries(Object.keys(series).map((k) => [k, 1])));
const rows = runs.map(({ phase, res }) => ({ phase, m: summarize(rets(res.curve)), to: res.turnoverPerYear }));
const trm = summarize(rets(tr.curve)), ewm = summarize(rets(ew.curve));
const sorted = (k) => rows.map((x) => x.m[k]).sort((a, b) => a - b);
const median = (xs) => xs[Math.floor(xs.length / 2)];
const sh = sorted('sharpe'), cg = sorted('cagr'), dd = sorted('maxDD');
const p = (x) => `${(x * 100).toFixed(1)}%`;

console.log(`REAL DATA (Tiingo) · TRAINING ERA ONLY (to ${TO}) · ${n} funds · champion settings (vol target ${p(champ.volTarget)}) · measured ${day(tr.dates[from])} → ${day(tr.dates.at(-1))}\n`);
console.log('Q1. The same strategy, rebalancing on different days of its 21-day cycle (diagnostic only):');
console.log(`${'Offset'.padStart(6)}${'Sharpe'.padStart(8)}${'CAGR'.padStart(8)}${'Max DD'.padStart(9)}${'Turnover'.padStart(10)}`);
for (const x of rows) console.log(`${String(x.phase).padStart(6)}${x.m.sharpe.toFixed(2).padStart(8)}${p(x.m.cagr).padStart(8)}${p(x.m.maxDD).padStart(9)}${`${x.to.toFixed(1)}×`.padStart(10)}`);
console.log(`\nSpread across the 21 offsets: Sharpe ${sh[0].toFixed(2)} to ${sh.at(-1).toFixed(2)} (median ${median(sh).toFixed(2)}, range ${(sh.at(-1) - sh[0]).toFixed(2)}); CAGR ${p(cg[0])} to ${p(cg.at(-1))}; worst drawdown ${p(dd[0])} to ${p(dd.at(-1))}.`);
console.log(`Champion as it runs today (offset 0): Sharpe ${rows[0].m.sharpe.toFixed(2)}, rank ${sh.indexOf(rows[0].m.sharpe) + 1} of 21.`);

console.log('\nQ2. Tranched champion (4 tranches at offsets 0, 5, 11, 16):');
console.log(`  Sharpe ${trm.sharpe.toFixed(2)} (median offset ${median(sh).toFixed(2)}, offset 0 ${rows[0].m.sharpe.toFixed(2)}) · CAGR ${p(trm.cagr)} · worst drawdown ${p(trm.maxDD)} (median offset ${p(median(dd))}) · turnover ${tr.turnoverPerYear.toFixed(1)}× (offset 0 ${rows[0].to.toFixed(1)}×)`);
console.log(`  Equal weight, same dates: Sharpe ${ewm.sharpe.toFixed(2)} · CAGR ${p(ewm.cagr)} · worst drawdown ${p(ewm.maxDD)}`);
const checks = [
  ['Q1 Sharpe range ≥ 0.05', sh.at(-1) - sh[0] >= 0.05],
  ['Q2 Sharpe within ±0.05 of the median offset', Math.abs(trm.sharpe - median(sh)) <= 0.05],
  ['Q2 drawdown ≤ median offset + 1 point', trm.maxDD <= median(dd) + 0.01],
  ['Q2 turnover within ±10% of offset 0', Math.abs(tr.turnoverPerYear / rows[0].to - 1) <= 0.1],
  ['Bug check: tranched Sharpe not > 0.1 below the median', trm.sharpe >= median(sh) - 0.1],
];
console.log('\nPre-registered expectations (docs/research/EXPERIMENTS.md, A-001):');
for (const [k, ok] of checks) console.log(`  ${ok ? 'met    ' : 'NOT met'}  ${k}`);
console.log('\nTraining-era evidence only. Nothing here is a holdout result, and none of the offsets is a candidate setting.');
