#!/usr/bin/env node
// Experiment A-004 (docs/research/EXPERIMENTS.md): turnover control. Does trading only half of the gap to the target
// at each rebalance keep the champion's results at a much lower turnover?
// TRAINING-ERA data only (Tiingo, to 2023-12-31), so the holdout years stay unseen. One candidate, fixed in the
// pre-registration: tradeRate 0.5. Everything else is the champion's frozen settings.
//   npm run turnover                -> prints the table and the pre-registered decision
//   npm run turnover -- --write     -> also saves the summary to research/turnover.json (numbers only, no prices)
//   npm run turnover -- --dry-run   -> the same code on simulated prices, to check it runs (never written)
// Every variant runs on all 21 rebalance calendars (phases 0..20), as in A-003, so calendar luck averages out.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, summarize } from '../portfolio-trend.js';

const TO = '2023-12-31', CALENDARS = 21, RATE = 0.5;
const DRY = process.argv.includes('--dry-run'), WRITE = process.argv.includes('--write') && !DRY;
const judged = loadJson('research/holdouts.json', { runs: [] }).runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
const day = (t) => String(t).slice(0, 10);

let series;
if (DRY) {
  const { trending } = await import('../test/helpers/synthetic.js');
  series = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`S${k}`, trending(2600, { seed: 70 + k, period: 300 + 50 * k, amp: 0.3 })]));
} else {
  if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run this.'); process.exit(2); }
  const uni = loadJson('research/universe.json', null);
  const { data } = await fetchTiingo(uni.symbols, { log: (m) => console.error(m) });
  const cut = (bars) => bars.filter((b) => day(b.t) <= TO);
  series = Object.fromEntries(data.map((d) => [d.symbol, cut(d.bars)]).filter(([, b]) => b.length > 900));
  // All or nothing: a run on part of the universe would not be comparable with A-001 to A-003. Retry later instead.
  if (Object.keys(series).length < uni.symbols.length) { console.error(`Only ${Object.keys(series).length} of ${uni.symbols.length} funds loaded; not running on partial data.`); process.exit(2); }
}

// The variants, fixed in the pre-registration. "As tested" is how every backtest and the paper record keep books;
// "real execution" is A-003's: holdings drift with prices and each decision trades at the next day's close.
const REAL = { drift: true, lag: 1 };
const VARIANTS = [
  { id: 'champion', label: 'Champion as tested, 5 bps', opt: {} },
  { id: 'partial', label: 'Half-way trading as tested, 5 bps (the candidate)', opt: { tradeRate: RATE }, vs: 'champion' },
  { id: 'champion-real', label: 'Champion, real execution, 5 bps', opt: { ...REAL } },
  { id: 'partial-real', label: 'Half-way trading, real execution, 5 bps', opt: { ...REAL, tradeRate: RATE }, vs: 'champion-real' },
  { id: 'champion-real-10', label: 'Champion, real execution, 10 bps', opt: { ...REAL, costBps: 10 } },
  { id: 'partial-real-10', label: 'Half-way trading, real execution, 10 bps', opt: { ...REAL, costBps: 10, tradeRate: RATE }, vs: 'champion-real-10' },
  { id: 'champion-real-20', label: 'Champion, real execution, 20 bps', opt: { ...REAL, costBps: 20 } },
  { id: 'partial-real-20', label: 'Half-way trading, real execution, 20 bps', opt: { ...REAL, costBps: 20, tradeRate: RATE }, vs: 'champion-real-20' },
];

const runs = VARIANTS.map((v) => ({ ...v, cals: Array.from({ length: CALENDARS }, (_, phase) => trendPortfolio(series, { ...champ, ...v.opt, phase })) }));
// E5, a bug check: a trade rate of 1 is the champion, exactly, on every calendar.
const sameAtOne = Array.from({ length: CALENDARS }, (_, phase) => trendPortfolio(series, { ...champ, tradeRate: 1, phase }))
  .every((r, j) => r.curve.every((x, t) => x === runs[0].cals[j].curve[t]));
const all = runs.flatMap((v) => v.cals);
const from = Math.max(...all.map((r) => r.start)), dates = all[0].dates;
const rets = (curve) => { const r = []; for (let t = from + 1; t < curve.length; t++) r.push(curve[t] / curve[t - 1] - 1); return r; };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const stat = (xs) => ({ cal0: xs[0], mean: mean(xs), min: Math.min(...xs), max: Math.max(...xs) });
for (const v of runs) {
  v.m = v.cals.map((r) => ({ ...summarize(rets(r.curve)), turnover: r.turnoverPerYear }));
  for (const k of ['sharpe', 'cagr', 'vol', 'maxDD', 'turnover']) v[k] = stat(v.m.map((x) => x[k]));
}
const by = Object.fromEntries(runs.map((v) => [v.id, v]));
for (const v of runs) if (v.vs) {
  const b = by[v.vs];
  v.diff = stat(v.m.map((x, j) => x.sharpe - b.m[j].sharpe));
  v.ddDiff = stat(v.m.map((x, j) => x.maxDD - b.m[j].maxDD));
  v.turnCut = 1 - v.turnover.mean / b.turnover.mean;
}

const p = (x, d = 1) => `${(x * 100).toFixed(d)}%`, s2 = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
const span = `${day(dates[from])} → ${day(dates.at(-1))}`;
console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run)' : 'REAL DATA (Tiingo)'} · TRAINING ERA ONLY (to ${TO}) · ${Object.keys(series).length} funds · champion settings · every variant on all ${CALENDARS} calendars · measured ${span}\n`);
console.log(`${'Variant'.padEnd(18)}${'Sharpe'.padStart(8)}${'21-cal mean'.padStart(13)}${'vs champion'.padStart(13)}${'range of that'.padStart(16)}${'CAGR'.padStart(8)}${'Max DD'.padStart(9)}${'Turnover'.padStart(10)}`);
for (const v of runs) console.log(`${v.id.padEnd(18)}${v.sharpe.cal0.toFixed(2).padStart(8)}${v.sharpe.mean.toFixed(2).padStart(13)}${(v.diff ? s2(v.diff.mean) : '').padStart(13)}${(v.diff ? `${s2(v.diff.min)} to ${s2(v.diff.max)}` : '').padStart(16)}${p(v.cagr.mean).padStart(8)}${p(v.maxDD.mean).padStart(9)}${`${v.turnover.mean.toFixed(1)}×`.padStart(10)}`);
console.log('\n"Sharpe" is calendar 0, the calendar the champion runs on. The other columns average all 21 calendars. Each');
console.log('half-way row is compared with the champion under the same accounting.');

const P = by.partial;
const checks = [
  ['E1 turnover falls by 30% to 50%', P.turnCut >= 0.3 && P.turnCut <= 0.5],
  ['E2 as tested at 5 bps, the mean Sharpe moves by between −0.05 and +0.02', P.diff.mean >= -0.05 && P.diff.mean <= 0.02],
  ['E3 real execution at 20 bps, the mean Sharpe is above the champion\'s', by['partial-real-20'].diff.mean > 0],
  ['E4 the mean worst drawdown moves by less than 2 points either way', Math.abs(P.ddDiff.mean) < 0.02],
  ['E5 bug check: a trade rate of 1 gives the champion exactly, on every calendar', sameAtOne],
];
console.log('\nPre-registered expectations (docs/research/EXPERIMENTS.md, A-004):');
for (const [k, ok] of checks) console.log(`  ${ok ? 'met    ' : 'NOT met'}  ${k}`);
const rules = [
  ['D1 turnover at least 25% lower', P.turnCut >= 0.25],
  ['D2 mean Sharpe no more than 0.05 below the champion\'s', P.diff.mean >= -0.05],
  ['D3 mean worst drawdown no more than 2 points deeper', P.ddDiff.mean <= 0.02],
];
const register = rules.every(([, ok]) => ok) && sameAtOne;
console.log('\nPre-registered decision (as tested, 21-calendar means):');
for (const [k, ok] of rules) console.log(`  ${ok ? 'yes' : 'NO '}  ${k}`);
console.log(`  -> ${register ? 'register `partial-trade` (the champion with tradeRate 0.5) as a forward challenger' : 'drop it: no book is added'}`);
console.log(`\nHalf-way trading against the champion, as tested: turnover ${by.champion.turnover.mean.toFixed(2)}× → ${P.turnover.mean.toFixed(2)}× a year (${p(P.turnCut)} lower); mean Sharpe ${s2(P.diff.mean)}; mean worst drawdown ${P.ddDiff.mean >= 0 ? '+' : '−'}${p(Math.abs(P.ddDiff.mean))}.`);
console.log('Training-era evidence only. It can register a challenger for the forward record; it is not evidence that one is better.');

if (WRITE) {
  const r4 = (x) => +x.toFixed(4), st = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, r4(x)]));
  const out = {
    experiment: 'A-004', date: new Date().toISOString().slice(0, 10), command: 'npm run turnover -- --write',
    data: 'Tiingo daily closes adjusted for splits and dividends, research universe, training era only (to 2023-12-31)',
    funds: Object.keys(series).length, calendars: CALENDARS, span, champion: champ, tradeRate: RATE,
    variants: runs.map((v) => ({ id: v.id, label: v.label, vs: v.vs ?? null, sharpe: st(v.sharpe), cagr: st(v.cagr), vol: st(v.vol), maxDD: st(v.maxDD), turnover: st(v.turnover), vsChampion: v.diff ? st(v.diff) : null, ddVsChampion: v.ddDiff ? st(v.ddDiff) : null, turnoverCut: v.vs ? r4(v.turnCut) : null })),
    expectations: checks.map(([k, ok]) => ({ text: k, met: ok })),
    decision: { rules: rules.map(([k, ok]) => ({ text: k, met: ok })), register },
  };
  writeFileSync(join(ROOT, 'research/turnover.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log('\nSaved research/turnover.json.');
}
