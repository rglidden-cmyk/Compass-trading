#!/usr/bin/env node
// Experiment A-003 (docs/research/EXPERIMENTS.md): how much do the backtest's shortcuts flatter the champion?
// TRAINING-ERA data only (Tiingo, to 2023-12-31), so the holdout years stay unseen. A diagnostic: it chooses nothing,
// adds no book and is not a try.
//   npm run shortcuts                -> prints the table
//   npm run shortcuts -- --write     -> also saves the summary to research/shortcuts.json (numbers only, no prices)
//   npm run shortcuts -- --dry-run   -> the same code on simulated prices, to check it runs (never written)
// Every variant runs on all 21 rebalance calendars (phases 0..20). A one-day delay also moves the trading days, and
// A-001 showed that the calendar alone moves the Sharpe by up to 0.17. Averaged over all 21 calendars, every variant
// trades on the same set of days, so the average difference is the cost of the shortcut itself, not calendar luck.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, summarize } from '../portfolio-trend.js';

const TO = '2023-12-31', CALENDARS = 21;
const DRY = process.argv.includes('--dry-run'), WRITE = process.argv.includes('--write') && !DRY;
const judged = loadJson('research/holdouts.json', { runs: [] }).runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
const day = (t) => String(t).slice(0, 10);

let series, bil;
if (DRY) {
  const { trending } = await import('../test/helpers/synthetic.js');
  series = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`S${k}`, trending(2600, { seed: 70 + k, period: 300 + 50 * k, amp: 0.3 })]));
  bil = series.S0.map((b, i) => ({ ...b, c: 100 * 1.0001 ** i }));
} else {
  if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run this.'); process.exit(2); }
  const uni = loadJson('research/universe.json', null);
  const { data } = await fetchTiingo([...uni.symbols, 'BIL'], { log: (m) => console.error(m) });
  const cut = (bars) => bars.filter((b) => day(b.t) <= TO);
  bil = cut(data.find((d) => d.symbol === 'BIL')?.bars ?? []);
  series = Object.fromEntries(data.filter((d) => d.symbol !== 'BIL').map((d) => [d.symbol, cut(d.bars)]).filter(([, b]) => b.length > 900));
  // All or nothing: a run on part of the universe would not be comparable with A-001 and A-002. Retry later instead.
  if (Object.keys(series).length < uni.symbols.length) { console.error(`Only ${Object.keys(series).length} of ${uni.symbols.length} funds loaded; not running on partial data.`); process.exit(2); }
  if (!bil.length) { console.error('No BIL bars; the T-bill context row needs them.'); process.exit(2); }
}

// The variants, fixed in the pre-registration. Everything else is the champion's frozen settings.
const VARIANTS = [
  { id: 'as-tested', label: 'As tested: fixed fractions, trades at the decision close, 5 bps', opt: {} },
  { id: 'drift', label: 'Holdings drift with prices between trades', opt: { drift: true } },
  { id: 'next-day', label: 'Trades at the next day\'s close', opt: { lag: 1 } },
  { id: 'realistic', label: 'Both: drift and next-day trading', opt: { drift: true, lag: 1 } },
  { id: 'realistic-10', label: 'Both, with costs of 10 bps', opt: { drift: true, lag: 1, costBps: 10 } },
  { id: 'realistic-20', label: 'Both, with costs of 20 bps', opt: { drift: true, lag: 1, costBps: 20 } },
  { id: 'realistic-tbills', label: 'Both, with idle cash earning T-bills (context: the one shortcut that understates)', opt: { drift: true, lag: 1, cash: bil } },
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
const base = runs[0];
for (const v of runs) v.diff = stat(v.m.map((x, j) => x.sharpe - base.m[j].sharpe));

// Health bands for the forward record (health.js), from the frozen champion exactly as it runs (as tested, calendar 0).
const champRun = base.cals[0], cr = []; for (let t = champRun.start + 1; t < champRun.curve.length; t++) cr.push(champRun.curve[t] / champRun.curve[t - 1] - 1);
const q = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
const vol63 = []; for (let i = 63; i <= cr.length; i++) { const w = cr.slice(i - 63, i), m = mean(w); vol63.push(Math.sqrt((w.reduce((a, x) => a + (x - m) ** 2, 0) / 62) * 252)); }
const eqc = [1]; for (const x of cr) eqc.push(eqc.at(-1) * (1 + x));
const dd252 = []; let worst = 0, peak = 1;
for (let i = 1; i < eqc.length; i++) { peak = Math.max(peak, eqc[i]); worst = Math.max(worst, 1 - eqc[i] / peak); const hi = Math.max(...eqc.slice(Math.max(0, i - 252), i + 1)); dd252.push(1 - eqc[i] / hi); }
const health = { vol63: { p5: q(vol63, 0.05), p50: q(vol63, 0.5), p95: q(vol63, 0.95) }, dd252: { p50: q(dd252, 0.5), p95: q(dd252, 0.95) }, worstDD: worst, span: `${day(dates[champRun.start])} → ${day(dates.at(-1))}` };

const p = (x, d = 1) => `${(x * 100).toFixed(d)}%`, s2 = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
const span = `${day(dates[from])} → ${day(dates.at(-1))}`;
console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run)' : 'REAL DATA (Tiingo)'} · TRAINING ERA ONLY (to ${TO}) · ${Object.keys(series).length} funds · champion settings · every variant on all ${CALENDARS} calendars · measured ${span}\n`);
console.log(`${'Variant'.padEnd(18)}${'Sharpe'.padStart(8)}${'21-cal mean'.padStart(13)}${'vs as tested'.padStart(14)}${'range of that'.padStart(16)}${'CAGR'.padStart(8)}${'Max DD'.padStart(9)}${'Turnover'.padStart(10)}`);
for (const v of runs) console.log(`${v.id.padEnd(18)}${v.sharpe.cal0.toFixed(2).padStart(8)}${v.sharpe.mean.toFixed(2).padStart(13)}${(v === base ? '' : s2(v.diff.mean)).padStart(14)}${(v === base ? '' : `${s2(v.diff.min)} to ${s2(v.diff.max)}`).padStart(16)}${p(v.cagr.mean).padStart(8)}${p(v.maxDD.mean).padStart(9)}${`${v.turnover.mean.toFixed(1)}×`.padStart(10)}`);
console.log('\n"Sharpe" is calendar 0, the calendar the champion runs on. The other columns average all 21 calendars.');

const by = Object.fromEntries(runs.map((v) => [v.id, v]));
// Each extra cost takes about turnover × cost off a year's return, compounded with the return itself.
const extraCost = (a, b, bps) => Math.abs((by[a].cagr.mean - by[b].cagr.mean) - (1 + by[a].cagr.mean) * by.realistic.turnover.mean * (bps / 1e4)) <= 0.001;
const checks = [
  ['E1 drift moves the mean Sharpe by less than 0.05 either way', Math.abs(by.drift.diff.mean) < 0.05],
  ['E2 next-day trading costs between 0 and 0.05 mean Sharpe', by['next-day'].diff.mean <= 0 && by['next-day'].diff.mean > -0.05],
  ['E3 bug check: 5→10 and 10→20 bps lower the mean annual return by turnover × the extra cost (±0.1 point)', extraCost('realistic', 'realistic-10', 5) && extraCost('realistic-10', 'realistic-20', 10)],
  ['E4 both shortcuts together: mean Sharpe within 0.08 of as tested', Math.abs(by.realistic.diff.mean) <= 0.08],
];
console.log('\nPre-registered expectations (docs/research/EXPERIMENTS.md, A-003):');
for (const [k, ok] of checks) console.log(`  ${ok ? 'met    ' : 'NOT met'}  ${k}`);
console.log(`\nHealth bands from the champion as it runs (${health.span}): 63-day realised volatility ${p(health.vol63.p5)} to ${p(health.vol63.p95)} (median ${p(health.vol63.p50)}); fall from the one-year high: median ${p(health.dd252.p50)}, 95th percentile ${p(health.dd252.p95)}; worst drawdown ${p(health.worstDD)}.`);
console.log('\nTraining-era evidence only. Nothing here is a holdout result, and no variant is a candidate setting.');

if (WRITE) {
  const r4 = (x) => +x.toFixed(4), st = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, r4(x)]));
  const out = {
    experiment: 'A-003', date: new Date().toISOString().slice(0, 10), command: 'npm run shortcuts -- --write',
    data: 'Tiingo daily closes adjusted for splits and dividends, research universe, training era only (to 2023-12-31)',
    funds: Object.keys(series).length, calendars: CALENDARS, span, champion: champ,
    variants: runs.map((v) => ({ id: v.id, label: v.label, sharpe: st(v.sharpe), cagr: st(v.cagr), vol: st(v.vol), maxDD: st(v.maxDD), turnover: st(v.turnover), vsAsTested: v === base ? null : st(v.diff) })),
    expectations: checks.map(([k, ok]) => ({ text: k, met: ok })),
    health: { span: health.span, vol63: st(health.vol63), dd252: st(health.dd252), worstDD: r4(health.worstDD) },
  };
  writeFileSync(join(ROOT, 'research/shortcuts.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log('\nSaved research/shortcuts.json.');
}
