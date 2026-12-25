#!/usr/bin/env node
// Experiments A-010, A-011 and A-012 (docs/research/EXPERIMENTS.md): do the ideas behind "quantum" and physics-based
// trading research improve the best training-era version so far, `equal-partial`? One option each, one setting each,
// fixed in the pre-registration, run once on TRAINING-ERA data only (Tiingo, to 2023-12-31).
//   A-010 eigen-parity: funds sized by eigenrisk parity on a noise-cleaned correlation matrix (weighting 'eigen')
//   A-011 qubo-select:  half of the funds, picked by the binary problem quantum annealers are given (select 'qubo')
//   A-012 cut-only:     the risk overlay may cut the book but never scale it up (riskOverlay 'down')
//   npm run quantum                -> prints the table and the pre-registered decisions
//   npm run quantum -- --write     -> also saves research/quantum.json (numbers only, no prices) and counts the three
//                                     tries in research/trials.json. Never writes over a result.
//   npm run quantum -- --dry-run   -> the same code on simulated prices, to check it runs (never written)
// Every variant runs on all 21 rebalance calendars, spread over the machine's processors.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOT, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { alignBars, trendPortfolio, summarize } from '../portfolio-trend.js';
import { holm, pairedSharpeTest } from '../league.js';

if (!isMainThread) {
  const { series, jobs } = workerData;
  for (const { v, phase, opt } of jobs) { const r = trendPortfolio(series, { ...opt, phase }); parentPort.postMessage({ v, phase, curve: r.curve, start: r.start, turnover: r.turnoverPerYear, dates: phase ? null : r.dates }); }
} else await main();

async function main() {
  const TO = '2023-12-31', CALENDARS = 21, STALE_DAYS = 10, MIN_GAIN = 0.02;
  const OUT = 'research/quantum.json', TRIALS = 'research/trials.json';
  const DRY = process.argv.includes('--dry-run'), WRITE = process.argv.includes('--write') && !DRY;
  const stop = (m) => { console.error(m); process.exit(2); };
  const day = (t) => String(t).slice(0, 10);
  const judged = loadJson('research/holdouts.json', { runs: [] }).runs.find((r) => r.type === 'portfolio' && !r.forced);
  if (!judged) stop('No frozen champion yet: run `npm run portfolio` first.');
  const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };
  if (WRITE && existsSync(join(ROOT, OUT))) stop(`${OUT} already holds a result, and it is never written over. Run without --write to see the numbers again.`);
  const trials = WRITE ? loadJson(TRIALS, null) : null;
  if (WRITE && !(trials?.families && Array.isArray(trials.log))) stop(`${TRIALS} is missing or incomplete, so the tries could not be counted; not running.`);

  let series;
  if (DRY) {
    const { trending } = await import('../test/helpers/synthetic.js');
    series = Object.fromEntries(Array.from({ length: 8 }, (_, k) => [`S${k}`, trending(2600, { seed: 70 + k, period: 300 + 50 * k, amp: 0.3 })]));
  } else {
    if (!hasTiingo()) stop('Add a free TIINGO_API_KEY to .env (https://www.tiingo.com) to run this.');
    // All or nothing, with the same checks as `npm run challengers`: every fund, to the end of the era, no stuck prices.
    const uni = loadJson('research/universe.json', null);
    const { data } = await fetchTiingo(uni.symbols);
    series = Object.fromEntries(data.map((d) => [d.symbol, d.bars.filter((b) => day(b.t) <= TO)]).filter(([, b]) => b.length > 900));
    if (Object.keys(series).length < uni.symbols.length) stop(`Only ${Object.keys(series).length} of ${uni.symbols.length} funds loaded; not running on partial data.`);
    const short = Object.entries(series).filter(([, b]) => day(b.at(-1).t) < '2023-12-29').map(([id]) => id);
    if (short.length) stop(`Price history stops early (${short.join(', ')}); not running on partial data.`);
    const { dates, close } = alignBars(series), stale = [];
    for (const [id, c] of Object.entries(close)) for (let t = 1, from = 0; t <= c.length; t++) {
      if (t < c.length && c[t] === c[from]) continue;
      if (c[from] != null && t - from >= STALE_DAYS) stale.push(`${id} from ${dates[from]}`);
      from = t;
    }
    if (stale.length) stop(`Stale prices (${stale.join('; ')}); not running on stale data.`);
  }

  const PARENT = { tradeRate: 0.5, model: { weights: 'equal' } }, REAL20 = { drift: true, lag: 1, costBps: 20 };
  const CANDIDATES = [
    { id: 'eigen-parity', exp: 'A-010', opt: { weighting: 'eigen' } },
    { id: 'qubo-select', exp: 'A-011', opt: { select: 'qubo' } },
    { id: 'cut-only', exp: 'A-012', opt: { riskOverlay: 'down' } },
  ];
  const runs = [
    { id: 'champion', opt: {} },
    { id: 'equal-partial', opt: PARENT },
    ...CANDIDATES.map((c) => ({ id: c.id, opt: { ...PARENT, ...c.opt }, vs: 'equal-partial' })),
    { id: 'equal-partial-real-20', opt: { ...PARENT, ...REAL20 } },
    ...CANDIDATES.map((c) => ({ id: `${c.id}-real-20`, opt: { ...PARENT, ...REAL20, ...c.opt }, vs: 'equal-partial-real-20' })),
  ].map((v) => ({ ...v, cals: [] }));
  const jobs = runs.flatMap((v, i) => Array.from({ length: CALENDARS }, (_, phase) => ({ v: i, phase, opt: { ...champ, ...v.opt } })));
  const threads = Math.max(1, Math.min(8, availableParallelism()));
  await Promise.all(Array.from({ length: threads }, (_, k) => new Promise((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { series, jobs: jobs.filter((_, j) => j % threads === k) } });
    w.on('message', (m) => { runs[m.v].cals[m.phase] = m; }); w.on('error', bad); w.on('exit', (code) => (code ? bad(new Error(`worker stopped with ${code}`)) : ok()));
  })));

  const all = runs.flatMap((v) => v.cals), from = Math.max(...all.map((r) => r.start)), dates = runs[0].cals[0].dates;
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const stat = (xs) => ({ cal0: xs[0], mean: mean(xs), min: Math.min(...xs), max: Math.max(...xs) });
  for (const v of runs) {
    const R = v.cals.map(({ curve }) => { const r = []; for (let t = from + 1; t < curve.length; t++) r.push(curve[t] / curve[t - 1] - 1); return r; });
    v.pooled = R[0].map((_, t) => mean(R.map((r) => r[t])));
    v.m = R.map((r, j) => ({ ...summarize(r), turnover: v.cals[j].turnover }));
    for (const k of ['sharpe', 'cagr', 'vol', 'maxDD', 'turnover']) v[k] = stat(v.m.map((x) => x[k]));
  }
  const by = Object.fromEntries(runs.map((v) => [v.id, v]));
  for (const v of runs) if (v.vs) {
    v.diff = stat(v.m.map((x, j) => x.sharpe - by[v.vs].m[j].sharpe));
    v.better = v.m.filter((x, j) => x.sharpe > by[v.vs].m[j].sharpe).length;
  }
  const raw = CANDIDATES.map((c) => pairedSharpeTest([{ a: by[c.id].pooled, b: by['equal-partial'].pooled }], { B: 2000, block: 20, seed: 7 }).p), adj = holm(raw);
  CANDIDATES.forEach((c, i) => { by[c.id].p = raw[i]; by[c.id].pHolm = adj[i]; });

  const pc = (x) => `${(x * 100).toFixed(1)}%`, sg = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(3)}`, span = `${day(dates[from])} → ${day(dates.at(-1))}`;
  console.log(`${DRY ? 'SIMULATED DATA: NOT EVIDENCE (dry run)' : 'REAL DATA (Tiingo)'} · TRAINING ERA ONLY (to ${TO}) · ${Object.keys(series).length} funds · all ${CALENDARS} calendars · ${span}`);
  console.log(`${'Variant'.padEnd(24)}${'Sharpe'.padStart(8)}${'21-cal mean'.padStart(13)}${'vs parent'.padStart(11)}${'better on'.padStart(11)}${'CAGR'.padStart(8)}${'Vol'.padStart(7)}${'Max DD'.padStart(8)}${'Turnover'.padStart(10)}${'p (Holm)'.padStart(10)}`);
  for (const v of runs) console.log(`${v.id.padEnd(24)}${v.sharpe.cal0.toFixed(3).padStart(8)}${v.sharpe.mean.toFixed(3).padStart(13)}${(v.diff ? sg(v.diff.mean) : '').padStart(11)}${(v.diff ? `${v.better}/${CALENDARS}` : '').padStart(11)}${pc(v.cagr.mean).padStart(8)}${pc(v.vol.mean).padStart(7)}${pc(v.maxDD.mean).padStart(8)}${`${v.turnover.mean.toFixed(2)}×`.padStart(10)}${(v.pHolm != null ? v.pHolm.toFixed(3) : '').padStart(10)}`);

  // Plumbing: the champion and the parent must reproduce A-006, or the run is void.
  const stack = loadJson('research/stack.json', null), old = (id) => stack?.variants?.find((v) => v.id === id);
  const plumbing = DRY || [['champion', 'champion'], ['equal-partial', 'both']].every(([a, b]) => old(b) && Math.abs(by[a].sharpe.mean - old(b).sharpe.mean) <= 0.005 && Math.abs(by[a].maxDD.mean - old(b).maxDD.mean) <= 0.0005);
  console.log(`\nPlumbing check (champion and equal-partial reproduce A-006): ${plumbing ? 'yes' : 'NO, so this run is VOID'}`);
  const decisions = Object.fromEntries(CANDIDATES.map((c) => {
    const v = by[c.id], rules = [
      [`D1 mean Sharpe at least ${MIN_GAIN} above equal-partial's`, v.diff.mean >= MIN_GAIN],
      ["D2 mean worst drawdown no more than 2 points deeper than the champion's", v.maxDD.mean <= by.champion.maxDD.mean + 0.02],
      ["D3 under real execution at 20 bps, mean Sharpe not below equal-partial's", by[`${c.id}-real-20`].diff.mean >= 0],
    ];
    return [c.exp, { id: c.id, rules, register: plumbing && rules.every(([, k]) => k) }];
  }));
  console.log('\nPre-registered decisions (21-calendar means):');
  for (const [exp, d] of Object.entries(decisions)) {
    console.log(`  ${exp} ${d.id}`);
    for (const [k, m] of d.rules) console.log(`    ${m ? 'yes' : 'NO '}  ${k}`);
    console.log(`    -> ${d.register ? `register \`${d.id}\` as a forward challenger` : 'drop it: no book is added'}`);
  }
  console.log('\nTraining-era evidence only. It can register a challenger for the forward record; it is not evidence that one is better.');
  if (!WRITE) return;

  const r4 = (x) => +x.toFixed(4), st = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, r4(x)])), date = new Date().toISOString().slice(0, 10);
  const out = {
    experiment: 'A-010, A-011, A-012', date, command: 'npm run quantum -- --write',
    data: 'Tiingo daily closes adjusted for splits and dividends, research universe, training era only (to 2023-12-31)',
    funds: Object.keys(series).length, calendars: CALENDARS, span, champion: champ, parent: PARENT, plumbing,
    variants: runs.map((v) => ({ id: v.id, vs: v.vs ?? null, ...Object.fromEntries(['sharpe', 'cagr', 'vol', 'maxDD', 'turnover'].map((k) => [k, st(v[k])])), vsParent: v.diff ? st(v.diff) : null, betterOn: v.better ?? null, p: v.p != null ? r4(v.p) : null, pHolm: v.pHolm != null ? r4(v.pHolm) : null })),
    decisions: Object.fromEntries(Object.entries(decisions).map(([e, d]) => [e, { id: d.id, rules: d.rules.map(([text, met]) => ({ text, met })), register: d.register }])),
  };
  let added = 0;
  for (const c of CANDIDATES) {
    const variant = `${c.exp} ${c.id}`;
    if (trials.log.some((x) => x.variant === variant)) continue;
    trials.families.trendPortfolio = (trials.families.trendPortfolio || 0) + 1;
    trials.log.push({ date, family: 'trendPortfolio', variant, window: `training era to ${TO}, mean of ${CALENDARS} calendars`, sharpe: r4(by[c.id].sharpe.mean) });
    added++;
  }
  writeFileSync(join(ROOT, TRIALS), JSON.stringify(trials, null, 2));
  writeFileSync(join(ROOT, OUT), `${JSON.stringify(out, null, 2)}\n`, { flag: 'wx' });
  console.log(`\nSaved ${OUT} and counted ${added} tries in ${TRIALS}.`);
}
