#!/usr/bin/env node
// Experiment A-006 (docs/research/EXPERIMENTS.md): do the two registered fixes stack? A-004 registered half-way trading
// (`partial-trade`) and A-005 equal rule weights (`equal-rules`), each tested alone. This runs the champion with both,
// against each of them, to see whether together they do better than either one.
// TRAINING-ERA data only (Tiingo, to 2023-12-31), so the holdout years stay unseen. One candidate, fixed in the
// pre-registration: tradeRate 0.5 and model weights 'equal'. Everything else is the champion's frozen settings.
//   npm run stack                -> prints the table and the pre-registered decision
//   npm run stack -- --write     -> also saves the summary to research/stack.json (numbers only)
//   npm run stack -- --dry-run   -> the same code on simulated prices, to check it runs (never written)
// Every variant runs on all 21 rebalance calendars (phases 0..20), as in A-003 to A-005, so calendar luck averages out.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, summarize } from '../portfolio-trend.js';

const TO = '2023-12-31', CALENDARS = 21;
const PARTIAL = { tradeRate: 0.5 }, EQUAL = { model: { weights: 'equal' } }, CANDIDATE = { ...PARTIAL, ...EQUAL };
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
  // All or nothing: a run on part of the universe would not be comparable with A-001 to A-005. Retry later instead.
  if (Object.keys(series).length < uni.symbols.length) { console.error(`Only ${Object.keys(series).length} of ${uni.symbols.length} funds loaded; not running on partial data.`); process.exit(2); }
}

// The variants, fixed in the pre-registration. "As tested" is how every backtest and the paper record keep books;
// "real execution" is A-003's: holdings drift with prices and each decision trades at the next day's close.
const REAL = { drift: true, lag: 1, costBps: 20 };
const VARIANTS = [
  { id: 'champion', label: 'Champion as tested, 5 bps', opt: {} },
  { id: 'partial', label: 'Half-way trading as tested, 5 bps (A-004\'s candidate)', opt: PARTIAL, vs: 'champion' },
  { id: 'equal', label: 'Equal rule weights as tested, 5 bps (A-005\'s candidate)', opt: EQUAL, vs: 'champion' },
  { id: 'both', label: 'Both together as tested, 5 bps (the candidate)', opt: CANDIDATE, vs: 'champion' },
  { id: 'champion-real-20', label: 'Champion, real execution, 20 bps', opt: REAL },
  { id: 'both-real-20', label: 'Both together, real execution, 20 bps', opt: { ...REAL, ...CANDIDATE }, vs: 'champion-real-20' },
];

const runs = VARIANTS.map((v) => ({ ...v, cals: Array.from({ length: CALENDARS }, (_, phase) => trendPortfolio(series, { ...champ, ...v.opt, phase })) }));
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
// a against b, calendar by calendar: Sharpe difference, worst-drawdown difference, turnover change, calendars better
const against = (a, b) => ({
  sharpe: stat(a.m.map((x, j) => x.sharpe - b.m[j].sharpe)),
  maxDD: stat(a.m.map((x, j) => x.maxDD - b.m[j].maxDD)),
  turnover: a.turnover.mean / b.turnover.mean - 1,
  better: a.m.filter((x, j) => x.sharpe > b.m[j].sharpe).length,
});
for (const v of runs) if (v.vs) v.diff = against(v, by[v.vs]);
const C = by.champion, P = by.partial, Q = by.equal, B = by.both;
const bVsP = against(B, P), bVsQ = against(B, Q);

const p = (x, d = 1) => `${(x * 100).toFixed(d)}%`, s2 = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
const pts = (x) => `${x >= 0 ? '+' : '−'}${(Math.abs(x) * 100).toFixed(1)} pts`;
const span = `${day(dates[from])} → ${day(dates.at(-1))}`;
console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run)' : 'REAL DATA (Tiingo)'} · TRAINING ERA ONLY (to ${TO}) · ${Object.keys(series).length} funds · champion settings · every variant on all ${CALENDARS} calendars · measured ${span}\n`);
console.log(`${'Variant'.padEnd(18)}${'Sharpe'.padStart(8)}${'21-cal mean'.padStart(13)}${'vs champion'.padStart(13)}${'range of that'.padStart(16)}${'CAGR'.padStart(8)}${'Vol'.padStart(7)}${'Max DD'.padStart(9)}${'Turnover'.padStart(10)}`);
for (const v of runs) console.log(`${v.id.padEnd(18)}${v.sharpe.cal0.toFixed(2).padStart(8)}${v.sharpe.mean.toFixed(2).padStart(13)}${(v.diff ? s2(v.diff.sharpe.mean) : '').padStart(13)}${(v.diff ? `${s2(v.diff.sharpe.min)} to ${s2(v.diff.sharpe.max)}` : '').padStart(16)}${p(v.cagr.mean).padStart(8)}${p(v.vol.mean).padStart(7)}${p(v.maxDD.mean).padStart(9)}${`${v.turnover.mean.toFixed(2)}×`.padStart(10)}`);
console.log('\n"Sharpe" is calendar 0, the calendar the champion runs on. The other columns average all 21 calendars. Each');
console.log('row is compared with the champion under the same accounting.');
for (const [name, d] of [['half-way trading alone', bVsP], ['equal rule weights alone', bVsQ], ['the champion', B.diff]]) {
  console.log(`Both together against ${name}: mean Sharpe ${s2(d.sharpe.mean)} (range ${s2(d.sharpe.min)} to ${s2(d.sharpe.max)}; better on ${d.better} of ${CALENDARS} calendars); worst drawdown ${pts(d.maxDD.mean)}; turnover ${d.turnover >= 0 ? '+' : '−'}${p(Math.abs(d.turnover), 0)}.`);
}

// E5, plumbing: the champion, partial and equal rows must reproduce A-004's and A-005's saved rows (same data, same
// code), to the precision they reported.
const a4 = loadJson('research/turnover.json', null)?.variants ?? [], a5 = loadJson('research/rule-weights.json', null)?.variants ?? [];
const same = (row, saved) => !!saved && Math.abs(row.sharpe.cal0 - saved.sharpe.cal0) < 0.005 && Math.abs(row.sharpe.mean - saved.sharpe.mean) < 0.005
  && Math.abs(row.maxDD.mean - saved.maxDD.mean) < 0.0005 && Math.abs(row.turnover.mean - saved.turnover.mean) < 0.05;
const reproduced = DRY ? null : same(C, a5.find((v) => v.id === 'champion')) && same(P, a4.find((v) => v.id === 'partial')) && same(Q, a5.find((v) => v.id === 'equal'));
const bugFree = DRY || reproduced;

const checks = [
  ['E1 turnover is lower than both parents\' (below half-way trading\'s)', B.turnover.mean < P.turnover.mean && B.turnover.mean < Q.turnover.mean],
  ['E2 as tested at 5 bps, the mean Sharpe is between 0.60 and 0.66', B.sharpe.mean >= 0.60 && B.sharpe.mean <= 0.66],
  ['E3 adding half-way trading to equal weights gains between 0 and its own gain on the champion', bVsQ.sharpe.mean >= 0 && bVsQ.sharpe.mean <= P.diff.sharpe.mean],
  ['E4 the mean worst drawdown is within 2 points of the champion\'s', Math.abs(B.diff.maxDD.mean) < 0.02],
  [`E5 plumbing: the champion, partial and equal rows reproduce A-004's and A-005's${DRY ? ' (skipped in a dry run)' : ''}`, bugFree],
];
console.log('\nPre-registered expectations (docs/research/EXPERIMENTS.md, A-006):');
for (const [k, ok] of checks) console.log(`  ${ok ? 'met    ' : 'NOT met'}  ${k}`);
const rules = [
  ['D1 mean Sharpe higher than both parents\' (half-way trading alone and equal rule weights alone)', B.sharpe.mean > P.sharpe.mean && B.sharpe.mean > Q.sharpe.mean],
  ['D2 mean worst drawdown no more than 2 points deeper than the champion\'s', B.diff.maxDD.mean <= 0.02],
];
const register = rules.every(([, ok]) => ok) && bugFree;
console.log('\nPre-registered decision (as tested, 21-calendar means):');
for (const [k, ok] of rules) console.log(`  ${ok ? 'yes' : 'NO '}  ${k}`);
console.log(`  -> ${!bugFree ? 'void: a plumbing check failed, so nothing is registered' : register ? 'register `equal-partial` (the champion with equal rule weights and half-way trading) as a forward challenger' : 'drop it: no book is added'}`);
console.log('Training-era evidence only. It can register a challenger for the forward record; it is not evidence that one is better.');

if (WRITE) {
  const r4 = (x) => +x.toFixed(4), st = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, typeof x === 'number' ? r4(x) : x]));
  const pair = (d) => ({ sharpe: st(d.sharpe), maxDD: st(d.maxDD), turnoverChange: r4(d.turnover), betterOn: d.better });
  const out = {
    experiment: 'A-006', date: new Date().toISOString().slice(0, 10), command: 'npm run stack -- --write',
    data: 'Tiingo daily closes adjusted for splits and dividends, research universe, training era only (to 2023-12-31)',
    funds: Object.keys(series).length, calendars: CALENDARS, span, champion: champ, candidate: CANDIDATE,
    variants: runs.map((v) => ({ id: v.id, label: v.label, vs: v.vs ?? null, sharpe: st(v.sharpe), cagr: st(v.cagr), vol: st(v.vol), maxDD: st(v.maxDD), turnover: st(v.turnover), vsChampion: v.diff ? st(v.diff.sharpe) : null, ddVsChampion: v.diff ? st(v.diff.maxDD) : null, turnoverChange: v.diff ? r4(v.diff.turnover) : null })),
    bothAgainst: { partial: pair(bVsP), equal: pair(bVsQ), champion: pair(B.diff) },
    expectations: checks.map(([k, ok]) => ({ text: k, met: ok })),
    decision: { rules: rules.map(([k, ok]) => ({ text: k, met: ok })), bugFree, register },
  };
  writeFileSync(join(ROOT, 'research/stack.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log('\nSaved research/stack.json.');
}
