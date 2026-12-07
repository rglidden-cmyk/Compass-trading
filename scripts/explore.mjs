#!/usr/bin/env node
// Exploration on TRAINING-ERA data only: every version of the algorithm on the research universe, using Tiingo's long
// history but stopping before the champion's holdout years, so the holdout stays untouched.
//   npm run explore                -> every trend version, judged as one of N tries vs equal weight
//   npm run explore -- --to 2022-12-31   (an earlier cut-off; never a later one than the default)
//   npm run explore -- --tranches 4      (each version run as 4 rebalance tranches, so the comparison is not driven by
//                                          which calendar days each version happens to trade on; also prints each
//                                          version's range across the 4 calendars; see docs/research/EXPERIMENTS.md A-001)
// Writes nothing. This is where new challengers are designed; a result here is a reason to pre-register a challenger in
// scripts/_books.mjs for the forward paper record, never proof on its own (it is in-sample for any idea tuned here).
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, fixedMix, summarize } from '../portfolio-trend.js';
import { verify } from '../verify.js';
import { earlyBooks, lateBooks } from './_books.mjs';

void ROOT;
// The champion's holdout is the last 30% of its Alpaca-era dates (2018/2020 onward), which starts in 2024. Everything
// up to the end of 2023 is training-era data.
const LIMIT = '2023-12-31';
const ai = process.argv.indexOf('--to');
const TO = ai > 0 && process.argv[ai + 1] && process.argv[ai + 1] < LIMIT ? process.argv[ai + 1] : LIMIT;
const ki = process.argv.indexOf('--tranches');
const K = ki > 0 ? Math.max(1, Math.min(21, Math.floor(Number(process.argv[ki + 1])) || 1)) : 1;
if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to explore.'); process.exit(2); }
const uni = loadJson('research/universe.json', null);
const log = loadJson('research/holdouts.json', { runs: [] });
const judged = log.runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };

const day = (t) => String(t).slice(0, 10);
const { data } = await fetchTiingo([...uni.symbols, 'BIL'], { log: () => {} });
const cut = (bars) => bars.filter((b) => day(b.t) <= TO);
const bil = cut(data.find((d) => d.symbol === 'BIL')?.bars ?? []);
const series = Object.fromEntries(data.filter((d) => d.symbol !== 'BIL').map((d) => [d.symbol, cut(d.bars)]).filter(([, b]) => b.length > 900));
if (Object.keys(series).length < 15) { console.error(`Only ${Object.keys(series).length} funds loaded; need at least 15.`); process.exit(2); }

const defs = Object.entries({ ...earlyBooks(champ, judged), ...lateBooks(champ) }).filter(([, d]) => d.kind === 'trend');
const tries = defs.length;
const ew = fixedMix(series, Object.fromEntries(Object.keys(series).map((k) => [k, 1])));
const rows = [];
// Run every version first (with --tranches, also each of its K calendars), then measure all of them on the same dates.
const runs = defs.map(([id, def]) => {
  const opt = { ...def.opt, ...(def.cash && bil.length ? { cash: bil } : {}) };
  const res = trendPortfolio(series, K > 1 ? { ...opt, tranches: K } : opt);
  const parts = K > 1 ? Array.from({ length: K }, (_, j) => trendPortfolio(series, { ...opt, phase: Math.round((j * (opt.rebalance ?? 21)) / K) })) : [];
  return { id, def, res, parts };
});
const start = Math.max(...runs.flatMap((x) => [x.res.start, ...x.parts.map((q) => q.start)])), spanDates = runs[0].res.dates;
const rets = (curve) => { const r = []; for (let t = start + 1; t < curve.length; t++) r.push(curve[t] / curve[t - 1] - 1); return r; };
for (const { id, def, res, parts } of runs) {
  const r = rets(res.curve), b = rets(ew.curve), dates = spanDates.slice(start + 1).map(day);
  const csv = ['date,strategy,benchmark', ...dates.map((d, i) => `${d},${r[i].toFixed(8)},${b[i].toFixed(8)}`)].join('\n');
  const rep = verify({ csv }, { name: def.label, trials: tries, turnoverPerYear: res.turnoverPerYear });
  const cal = parts.map((q) => summarize(rets(q.curve)).sharpe);
  rows.push({ id, m: summarize(r), verdict: rep.ok ? rep.verdict.label : 'n/a', cut: rep.stats?.haircut?.sharpe ?? null, cal: cal.length ? [Math.min(...cal), Math.max(...cal)] : null });
}
const ewr = []; for (let t = start + 1; t < ew.curve.length; t++) ewr.push(ew.curve[t] / ew.curve[t - 1] - 1);
const ewm = summarize(ewr);
rows.sort((a, b) => b.m.sharpe - a.m.sharpe);
const c = rows.find((x) => x.id === 'champion'), p = (x) => `${(x * 100).toFixed(1)}%`;
console.log(`REAL DATA (Tiingo) · TRAINING ERA ONLY (to ${TO}) · research universe, ${Object.keys(series).length} funds · ${tries} versions as ${tries} tries vs equal weight · ${day(spanDates[start])} → ${day(spanDates.at(-1))}\n`);
if (K > 1) console.log(`Every version runs as ${K} rebalance tranches; "Calendars" is its Sharpe range across those ${K} calendars run separately.\n`);
const calCol = (x) => (K > 1 ? (x.cal ? `${x.cal[0].toFixed(2)}–${x.cal[1].toFixed(2)}` : '').padStart(12) : '');
console.log(`${'Version'.padEnd(16)}${'Sharpe'.padStart(8)}${'vs champ'.padStart(10)}${'CAGR'.padStart(8)}${'Max DD'.padStart(9)}${K > 1 ? 'Calendars'.padStart(12) : ''}${'After tries'.padStart(13)}  Verdict`);
for (const x of rows) console.log(`${x.id.padEnd(16)}${x.m.sharpe.toFixed(2).padStart(8)}${(x.id === 'champion' ? '' : `${x.m.sharpe - c.m.sharpe >= 0 ? '+' : ''}${(x.m.sharpe - c.m.sharpe).toFixed(2)}`).padStart(10)}${p(x.m.cagr).padStart(8)}${p(x.m.maxDD).padStart(9)}${calCol(x)}${(x.cut == null ? '–' : x.cut.toFixed(2)).padStart(13)}  ${x.verdict}`);
console.log(`${'equal weight'.padEnd(16)}${ewm.sharpe.toFixed(2).padStart(8)}${''.padStart(10)}${p(ewm.cagr).padStart(8)}${p(ewm.maxDD).padStart(9)}`);
console.log(`\nTraining-era evidence only. ${K > 1 ? 'Differences smaller than the calendar ranges' : 'Differences under about 0.1 Sharpe, the size of calendar luck alone (A-001),'} are noise. Nothing here is a holdout result.`);
