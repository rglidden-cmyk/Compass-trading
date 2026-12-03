#!/usr/bin/env node
// The diversified trend portfolio on REAL data, honestly (docs/ALGO_IMPROVEMENT_PLAYBOOK.md Part 4.1).
//   npm run portfolio            -> choose the portfolio volatility target on the first 70% of dates (2 trials),
//                                   then judge it ONCE on the last 30% against 60/40, equal weight and SPY
//   npm run portfolio -- --demo  -> plumbing check on simulated data (nothing counted or recorded)
// Also reports an "aggressive" setting aimed at ~30% a year (paper only): the risk level that would have given about
// 30% on the training dates, allowing up to 2× gross with 5%/yr financing, and its holdout drawdown, stated plainly.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchUniverse, loadJson, STAMP } from './_data.mjs';
import { trendPortfolio, fixedMix, summarize } from '../portfolio-trend.js';
import { fnv1a } from '../verify.js';
import { pairedSharpeTest } from '../league.js';

const DEMO = process.argv.includes('--demo'), FORCE = process.argv.includes('--force');
const universe = loadJson('research/universe.json', { asOf: 'default', symbols: ['SPY', 'IEF', 'TLT', 'GLD', 'EFA', 'EEM'] });
const best = loadJson('research/best-config.json', null);
const trials = loadJson('research/trials.json', { families: {}, log: [] });
const log = loadJson('research/holdouts.json', { runs: [] });
const { demo, data } = await fetchUniverse(universe.symbols);
if (demo && !DEMO) { console.error('No real data (Alpaca keys missing in .env). Use --demo to check the plumbing.'); process.exit(2); }
const series = Object.fromEntries(data.filter((d) => d.bars.length > 900).map((d) => [d.symbol, d.bars]));
const model = best?.params ? Object.fromEntries(Object.entries(best.params).filter(([k]) => ['weights', 'refit', 'ruleCosts', 'maxRuleWeight', 'fdmFrom', 'volFloorPct', 'floor', 'offset', 'smooth', 'window'].includes(k)).map(([k, v]) => [k, k === 'maxRuleWeight' ? v / 100 : k === 'volFloorPct' ? (v === '' || v == null ? null : v / 100) : v])) : {};

const run = (o) => trendPortfolio(series, { model, ...o });
const seg = (res, from, to) => { const r = []; for (let t = Math.max(from, res.start) + 1; t <= to; t++) r.push(res.curve[t] / res.curve[t - 1] - 1); return summarize(r); };
const base = run({});
const T = base.dates.length, cut = Math.floor(T * 0.7);
const count = (label, m) => { if (demo) return; trials.families.trendPortfolio = (trials.families.trendPortfolio || 0) + 1; trials.log.push({ date: new Date().toISOString().slice(0, 10), family: 'trendPortfolio', variant: label, window: 'first 70% of dates', sharpe: +m.sharpe.toFixed(4) }); };

// Training: choose the portfolio volatility target (10% or 12%) by training Sharpe.
// Choose the vol target (10% or 12%) and whether to add the cross-sectional momentum tilt, on training dates only.
const cands = [0.10, 0.12].flatMap((v) => [0, 0.5].map((x) => ({ v, x, res: run({ volTarget: v, xsTilt: x }) })));
cands.forEach((c) => { c.train = seg(c.res, 0, cut); count(`volTarget ${c.v} xsTilt ${c.x}`, c.train); });
const pick = cands.sort((a, b) => b.train.sharpe - a.train.sharpe)[0];

// Aggressive (~30%/yr) setting: smallest vol target in a grid whose TRAINING CAGR reaches 30% (up to 2× gross).
const grid = [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5];
let aggr = null;
for (const v of grid) { const res = run({ volTarget: v, maxGross: 2, maxAsset: 0.6, xsTilt: pick.x }); const tr = seg(res, 0, cut); if (!aggr || tr.cagr < 0.3) aggr = { v, res, train: tr }; if (tr.cagr >= 0.3) break; }
count(`aggressive volTarget ${aggr.v}`, aggr.train);

const cfgId = fnv1a(JSON.stringify({ v: pick.v, x: pick.x, overlay: 'both', model, universe: universe.asOf }));
const prior = log.runs.filter((r) => r.type === 'portfolio' && r.configId === cfgId && !r.demo);
if (prior.length && !FORCE && !demo) { console.error(`This portfolio configuration was already judged on the holdout (${prior.map((r) => r.date).join(', ')}). Use --force only if you understand it overfits the holdout.`); process.exit(3); }

const sp = series.SPY ? { SPY: series.SPY } : null;
const mix6040 = series.SPY && series.IEF ? fixedMix({ SPY: series.SPY, IEF: series.IEF }, { SPY: 0.6, IEF: 0.4 }) : null;
const eqw = fixedMix(series, Object.fromEntries(Object.keys(series).map((k) => [k, 1])));
const spy = sp ? fixedMix(sp, { SPY: 1 }) : null;
const hold = (res) => seg(res.curve ? res : res, cut, T - 1);
const H = { portfolio: seg(pick.res, cut, T - 1), aggressive: seg(aggr.res, cut, T - 1), '60/40': mix6040 ? hold({ ...mix6040, start: 0 }) : null, 'equal weight': hold({ ...eqw, start: 0 }), SPY: spy ? hold({ ...spy, start: 0 }) : null };
const pct = (x) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
const lines = [`${STAMP(demo)} · ${Object.keys(series).length} ETFs · holdout ${base.dates[cut]} → ${base.dates[T - 1]} · costs 5 bps`, '',
  `${'Strategy'.padEnd(34)}${'Sharpe'.padStart(8)}${'CAGR'.padStart(9)}${'Vol'.padStart(8)}${'Max DD'.padStart(9)}`];
for (const [k, m] of Object.entries(H)) if (m) lines.push(`${(k === 'portfolio' ? `Trend portfolio (vol ${pick.v * 100}%${pick.x ? ', +XS tilt' : ''})` : k === 'aggressive' ? `Aggressive (vol ${aggr.v * 100}%, ≤2× gross)` : k).padEnd(34)}${m.sharpe.toFixed(2).padStart(8)}${pct(m.cagr).padStart(9)}${pct(m.vol).padStart(8)}${pct(m.maxDD).padStart(9)}`);
lines.push('', `Aggressive setting: chosen on training dates to reach ~30%/yr (training CAGR ${pct(aggr.train.cagr)}, training max drawdown ${pct(aggr.train.maxDD)}). On the holdout its worst drawdown was ${pct(H.aggressive.maxDD)}. It uses borrowing; paper only.`);
// Honesty checks on the holdout: (1) is the Sharpe lead over 60/40 more than luck? (paired block bootstrap)
// (2) year by year; (3) the worst 10% of 21-day SPY periods ("crisis alpha", Hurst, Ooi & Pedersen 2017).
const rets = (curve) => { const x = []; for (let t = cut + 1; t < T; t++) x.push(curve[t] / curve[t - 1] - 1); return x; };
const pr = rets(pick.res.curve);
let lead = null;
if (mix6040) {
  const test = lead = pairedSharpeTest([{ a: pr, b: rets(mix6040.curve) }], { B: 400 });
  lines.push('', `Lead over 60/40 (Sharpe difference ${test.diff.toFixed(3)}): p = ${test.p.toFixed(3)} ${test.p < 0.05 ? '(unlikely to be luck)' : '(could be luck)'}`);
}
const years = {};
for (let t = cut + 1; t < T; t++) { const y = base.dates[t].slice(0, 4); (years[y] ||= { p: 1, b: 1 }); years[y].p *= pick.res.curve[t] / pick.res.curve[t - 1]; if (mix6040) years[y].b *= mix6040.curve[t] / mix6040.curve[t - 1]; }
lines.push('', 'Year      Portfolio    60/40');
for (const [y, v] of Object.entries(years)) lines.push(`${y}      ${pct(v.p - 1).padStart(8)} ${mix6040 ? pct(v.b - 1).padStart(8) : ''}`);
if (spy) {
  const win = [];
  for (let t = cut + 21; t < T; t += 21) win.push({ s: spy.curve[t] / spy.curve[t - 21] - 1, p: pick.res.curve[t] / pick.res.curve[t - 21] - 1 });
  const worst = win.sort((a, b) => a.s - b.s).slice(0, Math.max(1, Math.round(win.length * 0.1)));
  const avg = (k) => worst.reduce((a, w) => a + w[k], 0) / worst.length;
  lines.push('', `Worst ${worst.length} SPY months of the holdout: SPY averaged ${pct(avg('s'))}, the portfolio ${pct(avg('p'))}.`);
}
lines.push(`Turnover: ${pick.res.turnoverPerYear.toFixed(1)}× a year. Idle cash earns 0% here (conservative).`, 'Past results do not predict future results. Research and paper trading only.');
console.log(lines.join('\n'));
if (!demo) {
  log.runs.push({ type: 'portfolio', date: new Date().toISOString().slice(0, 10), configId: cfgId, forced: prior.length > 0, volTarget: pick.v, xsTilt: pick.x, aggressiveVolTarget: aggr.v, holdout: H, leadVs6040: lead, holdoutFrom: base.dates[cut], holdoutTo: base.dates[T - 1] });
  writeFileSync(join(ROOT, 'research/holdouts.json'), JSON.stringify(log, null, 2));
  writeFileSync(join(ROOT, 'research/trials.json'), JSON.stringify(trials, null, 2));
}
