#!/usr/bin/env node
// Cross-market check: every version of the algorithm, run ONCE on a second universe that was never used to choose
// anything (research/universe-crosscheck.json, committed before any run), over its full Tiingo history.
//   npm run crosscheck      (needs TIINGO_API_KEY in .env; one-shot, like the holdout and the backcast)
// Each version is judged by Compass Verify against an equal-weight portfolio of the same 25 funds, counting every
// trend version as a try. This gives a fair answer, now, to "which improvements help?" instead of waiting months for
// the paper record. Caveat (printed): the ideas come from research that covers some of these markets.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, fixedMix, summarize, etfCarry } from '../portfolio-trend.js';
import { verify } from '../verify.js';
import { earlyBooks, lateBooks } from './_books.mjs';

const FORCE = process.argv.includes('--force');
if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run the cross-market check.'); process.exit(2); }
const uni = loadJson('research/universe-crosscheck.json', null);
const log = loadJson('research/holdouts.json', { runs: [] });
const judged = log.runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const prior = log.runs.filter((r) => r.type === 'crosscheck' && r.universeAsOf === uni.asOf);
if (prior.length && !FORCE) { console.error(`The cross-market check already ran on this universe (${prior.map((r) => r.date).join(', ')}). It is a one-shot test.`); process.exit(3); }

const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
const { data } = await fetchTiingo([...uni.symbols, 'BIL']);
const bil = data.find((d) => d.symbol === 'BIL')?.bars ?? null;
const series = Object.fromEntries(data.filter((d) => d.symbol !== 'BIL' && d.bars.length > 900).map((d) => [d.symbol, d.bars]));
if (Object.keys(series).length < 15) { console.error(`Only ${Object.keys(series).length} funds loaded; need at least 15.`); process.exit(2); }
const carry = bil ? Object.fromEntries(Object.entries(series).map(([k, b]) => [k, etfCarry(b, bil)])) : null;

// Every trend version from the paper record (the fixed SPY/IEF benchmarks don't apply to this universe).
const defs = Object.entries({ ...earlyBooks(champ, judged), ...lateBooks(champ, { withCarry: !!carry }) }).filter(([, d]) => d.kind === 'trend');
const tries = defs.length;
const ew = fixedMix(series, Object.fromEntries(Object.keys(series).map((k) => [k, 1])));
const day = (t) => String(t).slice(0, 10);
const rows = [];
let start = null, spanDates = null;
for (const [id, def] of defs) {
  const opt = { ...def.opt, ...(def.cash && bil ? { cash: bil } : {}), ...(def.needsCarry ? { carry } : {}) };
  const res = trendPortfolio(series, opt);
  if (start == null) { start = res.start; spanDates = res.dates; }
  const r = [], b = [], dates = [];
  for (let t = res.start + 1; t < res.dates.length; t++) { r.push(res.curve[t] / res.curve[t - 1] - 1); b.push(ew.curve[t] / ew.curve[t - 1] - 1); dates.push(day(res.dates[t])); }
  const csv = ['date,strategy,benchmark', ...dates.map((d, i) => `${d},${r[i].toFixed(8)},${b[i].toFixed(8)}`)].join('\n');
  const rep = verify({ csv }, { name: def.label, trials: tries, turnoverPerYear: res.turnoverPerYear });
  rows.push({ id, m: summarize(r), verdict: rep.ok ? rep.verdict.label : 'n/a', score: rep.ok ? rep.score.score : 0, cut: rep.stats?.haircut?.sharpe ?? null });
}
const ewm = (() => { const r = []; for (let t = start + 1; t < ew.curve.length; t++) r.push(ew.curve[t] / ew.curve[t - 1] - 1); return summarize(r); })();
const span = `${day(spanDates[start])} → ${day(spanDates.at(-1))}`;
rows.sort((a, b) => b.m.sharpe - a.m.sharpe);
const champRow = rows.find((x) => x.id === 'champion');
const p = (x) => `${(x * 100).toFixed(1)}%`;
console.log(`REAL DATA (Tiingo) · cross-market check · ${Object.keys(series).length} never-used funds · ${tries} versions, each judged as one of ${tries} tries vs equal weight · ${span}\n`);
console.log(`${'Version'.padEnd(14)}${'Sharpe'.padStart(8)}${'vs champ'.padStart(10)}${'CAGR'.padStart(8)}${'Max DD'.padStart(9)}${'After tries'.padStart(13)}  Verdict`);
for (const x of rows) console.log(`${x.id.padEnd(14)}${x.m.sharpe.toFixed(2).padStart(8)}${(x.id === 'champion' ? '' : `${x.m.sharpe - champRow.m.sharpe >= 0 ? '+' : ''}${(x.m.sharpe - champRow.m.sharpe).toFixed(2)}`).padStart(10)}${p(x.m.cagr).padStart(8)}${p(x.m.maxDD).padStart(9)}${(x.cut == null ? '–' : x.cut.toFixed(2)).padStart(13)}  ${x.verdict}`);
console.log(`${'equal weight'.padEnd(14)}${ewm.sharpe.toFixed(2).padStart(8)}${''.padStart(10)}${p(ewm.cagr).padStart(8)}${p(ewm.maxDD).padStart(9)}`);
console.log('\nSmall Sharpe differences (under about 0.1) between versions are within noise. Caveat: the ideas behind the challengers come from research that covers some of these markets.');
log.runs.push({ type: 'crosscheck', date: new Date().toISOString().slice(0, 10), universeAsOf: uni.asOf, span, forced: prior.length > 0, tries, funds: Object.keys(series).length,
  equalWeight: ewm, results: Object.fromEntries(rows.map((x) => [x.id, { ...x.m, verdict: x.verdict, score: x.score, haircutSharpe: x.cut }])) });
writeFileSync(join(ROOT, 'research/holdouts.json'), JSON.stringify(log, null, 2));
