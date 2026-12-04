#!/usr/bin/env node
// Backcast: a second out-of-sample test, on the years BEFORE the data the champion was built on.
//   npm run backcast      (needs TIINGO_API_KEY in .env; runs once, like the holdout)
// The champion's settings were chosen on Alpaca data that starts in late 2018 (SPY) / mid-2020 (the rest). Tiingo's
// longer history reaches back to each fund's launch, so the years before November 2018 (including 2000-02 and 2008)
// were never used to choose anything. The frozen champion is judged once on that period against 60/40, equal weight and SPY.
// Honest caveat, also printed: the method follows published trend research that itself covers those years, so this
// tests the specific settings, not the general idea of trend following.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, fixedMix, summarize } from '../portfolio-trend.js';
import { pairedSharpeTest } from '../league.js';

// First date of the Alpaca data the champion was built on. Measured with `npm run data` on 2026-12-03: SPY from
// 2018-11-01, every other ETF from 2020-07-27 (free IEX feed). Everything before this date was never seen.
const CUT = '2018-11-01';
const FORCE = process.argv.includes('--force');
if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run the backcast.'); process.exit(2); }
const universe = loadJson('research/universe.json', null);
const log = loadJson('research/holdouts.json', { runs: [] });
const judged = log.runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const prior = log.runs.filter((r) => r.type === 'backcast' && r.configId === judged.configId);
if (prior.length && !FORCE) { console.error(`The backcast for this champion already ran (${prior.map((r) => r.date).join(', ')}). It is a one-shot test.`); process.exit(3); }

const { data } = await fetchTiingo(universe.symbols);
const series = Object.fromEntries(data.filter((d) => d.bars.length > 900).map((d) => [d.symbol, d.bars]));
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
const res = trendPortfolio(series, champ);
const end = res.dates.findIndex((d) => d.slice(0, 10) >= CUT);
if (end < 0 || end - res.start < 504) { console.error('Not enough pre-2018 history after the warm-up to judge (need 2+ years).'); process.exit(2); }
const seg = (curve, from) => { const r = []; for (let t = from + 1; t < end; t++) r.push(curve[t] / curve[t - 1] - 1); return r; };
const from = res.start;
const mixes = {
  '60/40': series.SPY && series.IEF ? fixedMix({ SPY: series.SPY, IEF: series.IEF }, { SPY: 0.6, IEF: 0.4 }) : null,
  'equal weight': fixedMix(series, Object.fromEntries(Object.keys(series).map((k) => [k, 1]))),
  SPY: series.SPY ? fixedMix({ SPY: series.SPY }, { SPY: 1 }) : null,
};
const R = { portfolio: seg(res.curve, from) };
for (const [k, m] of Object.entries(mixes)) if (m) R[k] = seg(m.curve, from);
const S = Object.fromEntries(Object.entries(R).map(([k, r]) => [k, summarize(r)]));
const lead = R['60/40'] ? pairedSharpeTest([{ a: R.portfolio, b: R['60/40'] }], { B: 400 }) : null;
const p = (x) => `${(x * 100).toFixed(1)}%`;
const span = `${res.dates[from].slice(0, 10)} → ${res.dates[end - 1].slice(0, 10)}`;
console.log(`REAL DATA (Tiingo) · backcast ${span} · ${Object.keys(series).length} ETFs with enough history · frozen champion (vol ${champ.volTarget * 100}%)`);
console.log(`\n${'Strategy'.padEnd(20)}${'Sharpe'.padStart(8)}${'CAGR'.padStart(9)}${'Vol'.padStart(8)}${'Max DD'.padStart(9)}`);
for (const [k, m] of Object.entries(S)) console.log(`${(k === 'portfolio' ? 'Trend portfolio' : k).padEnd(20)}${m.sharpe.toFixed(2).padStart(8)}${p(m.cagr).padStart(9)}${p(m.vol).padStart(8)}${p(m.maxDD).padStart(9)}`);
if (lead) console.log(`\nLead over 60/40: Sharpe difference ${lead.diff.toFixed(2)}, p = ${lead.p.toFixed(3)} ${lead.p < 0.05 ? '(unlikely to be luck)' : '(could be luck)'}`);
console.log('\nCaveat: these years were never used to choose settings, but the trend method itself comes from research that covers them.');
console.log('Funds launched after the start join when they have enough history. Past results do not predict future results. Paper only.');
log.runs.push({ type: 'backcast', date: new Date().toISOString().slice(0, 10), configId: judged.configId, forced: prior.length > 0, span, symbols: Object.keys(series).length, results: S, leadVs6040: lead });
writeFileSync(join(ROOT, 'research/holdouts.json'), JSON.stringify(log, null, 2));
