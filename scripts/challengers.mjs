#!/usr/bin/env node
// Experiments A-007, A-008 and A-009 (docs/research/EXPERIMENTS.md): three challengers to the frozen champion, each one
// option with one setting fixed in the pre-registration, run once on TRAINING-ERA data only (Tiingo, to 2023-12-31).
//   A-007 cluster-fix: complete average-linkage clustering for the fund weights (clusterFix)
//   A-008 vol-buffer:  the trade buffer scaled by each fund's own volatility (bufferVol)
//   A-009 dd-brake:    scale the book down 1 -> 0.5 as its own drawdown goes from 10% to 20% (ddBrake)
//   npm run challengers                -> prints the tables and the pre-registered decisions
//   npm run challengers -- --write     -> also saves the summary to research/challengers.json (numbers only, no prices)
//                                         and counts the three tries in research/trials.json. Never writes over a result.
//   npm run challengers -- --dry-run   -> the same code on simulated prices, to check it runs (never written)
// Every variant runs on all 21 rebalance calendars (phases 0..20), as in A-003 to A-006.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { alignBars, trendPortfolio, summarize } from '../portfolio-trend.js';

const TO = '2023-12-31', CALENDARS = 21;
// Two trading weeks at one price. Quiet funds repeat a close for a few days; a feed that has stopped repeats it for long.
const STALE_DAYS = 10;
const OUT = 'research/challengers.json', TRIALS = 'research/trials.json';
const DRY = process.argv.includes('--dry-run'), WRITE = process.argv.includes('--write') && !DRY;
const judged = loadJson('research/holdouts.json', { runs: [] }).runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('No frozen champion yet: run `npm run portfolio` first.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
const day = (t) => String(t).slice(0, 10);
// Checked before anything is downloaded: the first result stands, and without the trials file no try could be counted.
if (WRITE && existsSync(join(ROOT, OUT))) { console.error(`${OUT} already holds a result, and it is never written over. Run without --write to see the numbers again.`); process.exit(2); }
const trials = WRITE ? loadJson(TRIALS, null) : null;
if (WRITE && !(trials?.families && Array.isArray(trials.log))) { console.error(`${TRIALS} is missing or incomplete, so the tries could not be counted; not running.`); process.exit(2); }

let series;
if (DRY) {
  const { trending } = await import('../test/helpers/synthetic.js');
  series = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`S${k}`, trending(2600, { seed: 70 + k, period: 300 + 50 * k, amp: 0.3 })]));
} else {
  if (!hasTiingo()) { console.error('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run this.'); process.exit(2); }
  const uni = loadJson('research/universe.json', null);
  const failed = [];
  const { data } = await fetchTiingo(uni.symbols, { log: (m) => { failed.push(m); console.error(m); } });
  if (failed.some((m) => /HTTP (401|403)\b/.test(m))) console.error('Tiingo rejected the key. Check TIINGO_API_KEY in .env (no spaces or quotes); running again will not help until it is fixed.');
  else if (failed.some((m) => /HTTP 429\b/.test(m))) console.error(`Tiingo's rate limit was reached. This run needs ${uni.symbols.length} requests; wait an hour and run it again.`);
  const cut = (bars) => bars.filter((b) => day(b.t) <= TO);
  series = Object.fromEntries(data.map((d) => [d.symbol, cut(d.bars)]).filter(([, b]) => b.length > 900));
  // All or nothing: a run on part of the universe would not be comparable with earlier studies. Retry later instead.
  if (Object.keys(series).length < uni.symbols.length) { console.error(`Only ${Object.keys(series).length} of ${uni.symbols.length} funds loaded; not running on partial data.`); process.exit(2); }
  // Every fund must reach the end of the era: the engine would carry a short history forward as a flat price.
  const last = Object.entries(series).map(([id, b]) => [id, day(b.at(-1).t)]), end = last.map(([, d]) => d).sort().at(-1);
  const short = last.filter(([, d]) => d < end || d < '2023-12-29');
  if (short.length) { console.error(`Price history stops early (${short.map(([id, d]) => `${id} at ${d}`).join(', ')}); not running on partial data.`); process.exit(2); }
  // The same goes for a stretch inside the era. Checked on the aligned series, where a missing day repeats the last
  // price just as a stuck feed does, so both show up as one long run of one close.
  const { dates, close } = alignBars(series), stale = [];
  for (const [id, c] of Object.entries(close)) {
    for (let t = 1, from = 0; t <= c.length; t++) {
      if (t < c.length && c[t] === c[from]) continue;
      if (c[from] != null && t - from >= STALE_DAYS) stale.push(`${id} at one price for ${t - from} trading days from ${dates[from]}`);
      from = t;
    }
  }
  if (stale.length) { console.error(`Stale prices (${stale.join('; ')}); not running on stale data.`); process.exit(2); }
}

const REAL20 = { drift: true, lag: 1, costBps: 20 };
const CANDIDATES = [
  { id: 'cluster-fix', exp: 'A-007', opt: { clusterFix: true } },
  { id: 'vol-buffer', exp: 'A-008', opt: { bufferVol: true } },
  { id: 'dd-brake', exp: 'A-009', opt: { ddBrake: true } },
];
const VARIANTS = [
  { id: 'champion', opt: {} },
  ...CANDIDATES.map((c) => ({ id: c.id, opt: c.opt, vs: 'champion' })),
  { id: 'champion-real-20', opt: REAL20 },
  ...CANDIDATES.map((c) => ({ id: `${c.id}-real-20`, opt: { ...REAL20, ...c.opt }, vs: 'champion-real-20' })),
];
const runs = VARIANTS.map((v) => ({ ...v, cals: Array.from({ length: CALENDARS }, (_, phase) => trendPortfolio(series, { ...champ, ...v.opt, phase })) }));
// A-007 diagnostic, reported before reading any returns in the pre-registration: on how many of calendar 0's days did
// the fixed clustering give a different set of fund weights from the champion's?
const calendar0 = (id) => runs.find((v) => v.id === id).cals[0].weights;
const w0 = calendar0('champion'), w1 = calendar0('cluster-fix');
let live = 0, differ = 0;
for (let t = 0; t < w0.length; t++) if (w0[t] && Object.values(w0[t]).some((x) => x)) { live++; if (Object.keys(w0[t]).some((k) => Math.abs(w0[t][k] - (w1[t]?.[k] ?? 0)) > 1e-12)) differ++; }
const clusterDiffer = live ? differ / live : 0;

console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run) · ' : ''}A-007 diagnostic: the fixed clustering changed the fund weights on ${(clusterDiffer * 100).toFixed(1)}% of calendar 0's invested days.\n`);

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
  v.better = v.m.filter((x, j) => x.sharpe > b.m[j].sharpe).length;
}
const p = (x, d = 1) => `${(x * 100).toFixed(d)}%`, s2 = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;
const span = `${day(dates[from])} → ${day(dates.at(-1))}`;
console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run)' : 'REAL DATA (Tiingo)'} · TRAINING ERA ONLY (to ${TO}) · ${Object.keys(series).length} funds · champion settings · every variant on all ${CALENDARS} calendars · ${span}`);
console.log(`${'Variant'.padEnd(24)}${'Sharpe'.padStart(8)}${'21-cal mean'.padStart(13)}${'vs champion'.padStart(13)}${'better on'.padStart(11)}${'CAGR'.padStart(8)}${'Max DD'.padStart(9)}${'Turnover'.padStart(10)}`);
for (const v of runs) console.log(`${v.id.padEnd(24)}${v.sharpe.cal0.toFixed(2).padStart(8)}${v.sharpe.mean.toFixed(2).padStart(13)}${(v.diff ? s2(v.diff.mean) : '').padStart(13)}${(v.diff ? `${v.better}/${CALENDARS}` : '').padStart(11)}${p(v.cagr.mean).padStart(8)}${p(v.maxDD.mean).padStart(9)}${`${v.turnover.mean.toFixed(2)}×`.padStart(10)}`);

const C = by['cluster-fix'], V = by['vol-buffer'], D = by['dd-brake'];
const decisions = {
  'A-007': [['D1 mean Sharpe difference is not negative', C.diff.mean >= 0], ['D2 mean worst drawdown no more than 5 points deeper', C.ddDiff.mean <= 0.05], ['D3 the fixed clustering changes the fund weights on at least 1% of invested days (otherwise it is the same book)', clusterDiffer >= 0.01]],
  'A-008': [['D1 turnover is lower', V.turnCut > 0], ['D2 mean Sharpe is not lower than the champion\'s', V.diff.mean >= 0]],
  'A-009': [['D1 mean worst drawdown is shallower', D.ddDiff.mean < 0], ['D2 mean Sharpe is no more than 0.03 below the champion\'s', D.diff.mean >= -0.03]],
};
const book = { 'A-007': 'cluster-fix', 'A-008': 'vol-buffer', 'A-009': 'dd-brake' };
const verdict = {};
console.log('\nPre-registered decisions (as tested, 21-calendar means):');
for (const [exp, rules] of Object.entries(decisions)) {
  const ok = rules.every(([, k]) => k); verdict[exp] = ok;
  console.log(`  ${exp} ${book[exp]}`);
  for (const [k, m] of rules) console.log(`    ${m ? 'yes' : 'NO '}  ${k}`);
  console.log(`    -> ${ok ? `register \`${book[exp]}\` as a forward challenger` : 'drop it: no book is added'}`);
}
// What each entry said it expected, so the result can say which held. Expectations decide nothing.
const expectations = [
  ['A-007 E1 the weights differ on only a minority of days', clusterDiffer < 0.5],
  ['A-007 E2 the mean Sharpe moves by less than 0.05 either way', Math.abs(C.diff.mean) < 0.05],
  ['A-007 E3 the mean worst drawdown moves by less than 2 points either way', Math.abs(C.ddDiff.mean) < 0.02],
  ['A-008 E1 turnover changes by less than 15% either way', Math.abs(V.turnCut) < 0.15],
  ['A-008 E2 the mean Sharpe moves by less than 0.03 either way', Math.abs(V.diff.mean) < 0.03],
  ['A-009 E1 the mean worst drawdown is shallower by 1 to 4 points', D.ddDiff.mean <= -0.01 && D.ddDiff.mean >= -0.04],
  ['A-009 E2 the mean Sharpe falls by 0 to 0.03', D.diff.mean <= 0 && D.diff.mean >= -0.03],
];
console.log('\nPre-registered expectations:');
for (const [k, met] of expectations) console.log(`  ${met ? 'met    ' : 'NOT met'}  ${k}`);
console.log('\nTraining-era evidence only. It can register a challenger for the forward record; it is not evidence that one is better.');
if (!DRY && !WRITE) console.log('Nothing saved and no try counted. A run on real data is a try: --write saves it and counts it.');

if (WRITE) {
  const r4 = (x) => +x.toFixed(4), st = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, r4(x)]));
  const out = {
    experiment: 'A-007, A-008, A-009', date: new Date().toISOString().slice(0, 10), command: 'npm run challengers -- --write',
    data: 'Tiingo daily closes adjusted for splits and dividends, research universe, training era only (to 2023-12-31)',
    funds: Object.keys(series).length, calendars: CALENDARS, span, champion: champ, clusterDiffersShare: r4(clusterDiffer),
    variants: runs.map((v) => ({ id: v.id, vs: v.vs ?? null, sharpe: st(v.sharpe), cagr: st(v.cagr), vol: st(v.vol), maxDD: st(v.maxDD), turnover: st(v.turnover), vsChampion: v.diff ? st(v.diff) : null, ddVsChampion: v.ddDiff ? st(v.ddDiff) : null, betterOn: v.better ?? null })),
    decisions: Object.fromEntries(Object.entries(decisions).map(([e, rules]) => [e, { rules: rules.map(([k, ok]) => ({ text: k, met: ok })), register: verdict[e] }])),
    expectations: expectations.map(([text, met]) => ({ text, met })),
  };
  // One try per candidate, as each entry says. Tries first: if saving the result then fails, running again finds them
  // already listed and does not count them twice.
  let added = 0;
  for (const c of CANDIDATES) {
    const variant = `${c.exp} ${c.id}`;
    if (trials.log.some((x) => x.variant === variant)) continue;
    trials.families.trendPortfolio = (trials.families.trendPortfolio || 0) + 1;
    trials.log.push({ date: out.date, family: 'trendPortfolio', variant, window: `training era to ${TO}, mean of ${CALENDARS} calendars`, sharpe: r4(by[c.id].sharpe.mean) });
    added++;
  }
  writeFileSync(join(ROOT, TRIALS), JSON.stringify(trials, null, 2));
  writeFileSync(join(ROOT, OUT), `${JSON.stringify(out, null, 2)}\n`, { flag: 'wx' });
  console.log(`\nSaved ${OUT} and counted ${added} tries in ${TRIALS}.`);
}
