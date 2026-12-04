#!/usr/bin/env node
// Strategy zoo: every published strategy built into Compass, run on the fixed universe and judged by Compass Verify.
//   npm run zoo                -> real data (Alpaca); add --long to use Tiingo's decades of history
//   npm run zoo -- --demo      -> plumbing check on simulated data
// Each strategy is run on every ETF with costs (5 bps), its daily returns are averaged into one equal-weight book, and
// the book is checked with trials = the number of strategies in the zoo, so the best of the bunch is not mistaken for
// skill. This is the product judging the textbook: which famous rules survive an honest luck correction?
import { fetchUniverse, fetchTiingo, hasTiingo, loadJson, STAMP } from './_data.mjs';
import { STRATEGIES, backtest } from '../strategies.js';
import { verify } from '../verify.js';
import { writeFileSync } from 'node:fs';

const DEMO = process.argv.includes('--demo'), LONG = process.argv.includes('--long');
const universe = loadJson('research/universe.json', null);
let demo = false, data;
if (LONG) { if (!hasTiingo()) { console.error('--long needs TIINGO_API_KEY in .env.'); process.exit(2); } ({ data } = await fetchTiingo(universe.symbols)); }
else ({ demo, data } = await fetchUniverse(universe.symbols, { log: () => {} }));
if (!data?.length) { console.error('No price data loaded, so the zoo cannot run.'); process.exit(2); }
if (demo && !DEMO) { console.error('No real data (Alpaca keys missing in .env). Use --demo to check the plumbing.'); process.exit(2); }

// Simple, self-contained rules only (the Compass meta-strategies and ML are excluded: they are not textbook rules).
const SKIP = new Set(['compass', 'ml', 'regime', 'superEnsemble', 'superAdaptive', 'quantEnsemble', 'quantEnsemble31', 'counselScore', 'custom']);
const keys = Object.keys(STRATEGIES).filter((k) => !SKIP.has(k));
// Buy and hold is the reference, not a strategy being tried: it is judged as a single try and not counted in the family.
const tries = keys.filter((k) => k !== 'buyhold').length;
const assets = data.filter((d) => d.bars.length > 600);
const day = (t) => String(t).slice(0, 10);
const spy = assets.find((d) => d.symbol === 'SPY');
const spyRet = new Map(spy ? spy.bars.slice(1).map((b, i) => [day(b.t), b.c / spy.bars[i].c - 1]) : []);

console.log(`${STAMP(demo)}${LONG ? ' (Tiingo long history)' : ''} · ${keys.length} strategies × ${assets.length} ETFs · 5 bps costs · each rule judged as one of ${tries} tries (buy and hold as the reference), against SPY\n`);
const rows = [];
for (const k of keys) {
  // Equal-weight book across ETFs: average the daily returns of every ETF the strategy can trade that day.
  const byDay = new Map();
  for (const a of assets) {
    const bt = backtest(a.bars, k, {}, { costBps: 5 });
    for (let i = 1; i < a.bars.length; i++) {
      const r = bt.curve[i] / bt.curve[i - 1] - 1;
      if (!Number.isFinite(r)) continue;
      const d = day(a.bars[i].t), x = byDay.get(d) || [0, 0];
      x[0] += r; x[1]++; byDay.set(d, x);
    }
  }
  const dates = [...byDay.keys()].sort().filter((d) => spyRet.has(d));
  const csv = ['date,strategy,benchmark', ...dates.map((d) => { const [s, n] = byDay.get(d); return `${d},${(s / n).toFixed(7)},${spyRet.get(d).toFixed(7)}`; })].join('\n');
  const rep = verify({ csv }, { name: STRATEGIES[k].name, trials: k === 'buyhold' ? 1 : tries, turnoverPerYear: null });
  if (!rep.ok) { rows.push({ name: STRATEGIES[k].name, label: 'n/a', score: 0 }); continue; }
  rows.push({ ref: k === 'buyhold', name: STRATEGIES[k].name + (k === 'buyhold' ? ' (reference)' : ''), label: rep.verdict.label, score: rep.score.score, sharpe: rep.stats.reportedSharpe, cut: rep.stats.haircut?.sharpe, oos: rep.stats.oosSharpe, dd: rep.stats.fullMaxDrawdown, flags: rep.flags.map((f) => f.id) });
}
rows.sort((a, b) => b.score - a.score);
const f = (x, d = 2) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d));
console.log(`${'Strategy'.padEnd(44)}${'Verdict'.padEnd(17)}${'Score'.padStart(6)}${'Sharpe'.padStart(8)}${'→ after tries'.padStart(14)}${'OOS'.padStart(7)}${'Max DD'.padStart(8)}`);
for (const r of rows) console.log(`${r.name.slice(0, 43).padEnd(44)}${r.label.padEnd(17)}${String(r.score).padStart(6)}${f(r.sharpe).padStart(8)}${f(r.cut).padStart(14)}${f(r.oos).padStart(7)}${(r.dd == null ? '–' : `${(r.dd * 100).toFixed(0)}%`).padStart(8)}${r.flags?.length ? `  ${r.flags.join(',')}` : ''}`);
const passed = rows.filter((r) => !r.ref && ['Verified', 'Promising'].includes(r.label)).length;
console.log(`\n${passed} of ${tries} textbook strategies earn "Verified" or "Promising" after the luck correction.`);
// Save the result for the website's Evidence page (results only, never prices). Demo runs are never saved.
if (!demo) {
  const out = { version: 'zoo-1', date: new Date().toISOString().slice(0, 10), command: `npm run zoo${LONG ? ' -- --long' : ''}`, data: LONG ? 'Tiingo daily, adjusted for dividends' : 'Alpaca daily (IEX), split-adjusted', universe: 'research/universe.json', costBps: 5, tries, reference: 'Buy and hold (judged as a single try, not counted)', passed,
    rows: rows.filter((r) => !r.ref).map((r) => ({ name: r.name, sharpe: r.sharpe ?? null, cut: r.cut ?? null, verdict: r.label, score: r.score, oos: r.oos ?? null, maxDD: r.dd ?? null, flags: r.flags || [] })),
    referenceRow: rows.filter((r) => r.ref).map((r) => ({ name: r.name, sharpe: r.sharpe ?? null, verdict: r.label, maxDD: r.dd ?? null }))[0] || null };
  writeFileSync('research/zoo.json', JSON.stringify(out, null, 1) + '\n');
  console.log('Saved research/zoo.json (results only).');
}
