#!/usr/bin/env node
// Is the champion on a plateau or a spike? Varies the portfolio settings around the champion and measures the Sharpe
// on the TRAINING dates only (the first 70%; the holdout is never touched again).
//   npm run robustness            -> real data
//   npm run robustness -- --demo  -> plumbing check on simulated data
// This is a diagnostic, not a search: nothing is chosen from it and the champion does not change. A robust champion
// has neighbours that perform about as well; a fragile one stands alone, which suggests its training result was luck.
import { ROOT, fetchUniverse, loadJson, STAMP } from './_data.mjs';
import { trendPortfolio, summarize } from '../portfolio-trend.js';

const DEMO = process.argv.includes('--demo');
const universe = loadJson('research/universe.json', null);
const holdouts = loadJson('research/holdouts.json', { runs: [] });
const judged = holdouts.runs.find((r) => r.type === 'portfolio' && !r.forced);
const champ = { volTarget: judged?.volTarget ?? 0.1, rebalance: 21, buffer: 0.02, xsTilt: judged?.xsTilt ?? 0 };

const { demo, data } = await fetchUniverse(universe.symbols, { log: () => {} });
if (!data.length) { console.error('No price data loaded.'); process.exit(2); }
if (demo && !DEMO) { console.error('No real data (Alpaca keys missing in .env). Use --demo to check the plumbing.'); process.exit(2); }
const series = Object.fromEntries(data.filter((d) => d.bars.length > 900).map((d) => [d.symbol, d.bars]));

const trainSharpe = (o) => {
  const res = trendPortfolio(series, { ...champ, ...o });
  const cut = Math.floor(res.dates.length * 0.7), r = [];
  for (let t = res.start + 1; t <= cut; t++) r.push(res.curve[t] / res.curve[t - 1] - 1);
  return summarize(r);
};

const vols = [0.08, 0.1, 0.12, 0.14], rebs = [10, 21, 42], bufs = [0.01, 0.02, 0.04];
const base = trainSharpe({});
console.log(`${STAMP(demo)} · training dates only (first 70%) · champion: vol ${champ.volTarget * 100}%, rebalance ${champ.rebalance}d, buffer ${champ.buffer * 100}%`);
console.log(`Champion training Sharpe ${base.sharpe.toFixed(2)}\n`);
const grid = [];
console.log(`${'vol \\ rebalance, buffer'.padEnd(24)}${rebs.flatMap((r) => bufs.map((b) => `${r}d/${b * 100}%`.padStart(9))).join('')}`);
for (const v of vols) {
  const row = [];
  for (const rb of rebs) for (const bf of bufs) { const m = trainSharpe({ volTarget: v, rebalance: rb, buffer: bf }); row.push(m.sharpe); grid.push({ v, rb, bf, s: m.sharpe }); }
  console.log(`${`${(v * 100).toFixed(0)}%`.padEnd(24)}${row.map((x) => x.toFixed(2).padStart(9)).join('')}`);
}
const close = grid.filter((g) => Math.abs(g.s - base.sharpe) <= 0.15).length / grid.length;
const better = grid.filter((g) => g.s > base.sharpe + 0.15).length;
const sorted = grid.map((g) => g.s).sort((a, b) => a - b);
const median = sorted[sorted.length >> 1];
console.log(`\n${Math.round(close * 100)}% of the ${grid.length} nearby settings are within 0.15 Sharpe of the champion; median ${median.toFixed(2)}, range ${sorted[0].toFixed(2)} to ${sorted.at(-1).toFixed(2)}.`);
console.log(close >= 0.6 ? 'Verdict: PLATEAU. The result does not hinge on the exact settings.' : close >= 0.3 ? 'Verdict: MIXED. Some sensitivity to the settings; treat the holdout result with extra caution.' : 'Verdict: SPIKE. The champion stands out from its neighbours, which suggests luck in training.');
if (better) console.log(`${better} setting(s) did noticeably better on training dates. They must NOT replace the champion on this evidence: that would be tuning after seeing the holdout. Pre-register them as paper challengers instead.`);
console.log('Nothing was saved or changed. Training dates only.');
