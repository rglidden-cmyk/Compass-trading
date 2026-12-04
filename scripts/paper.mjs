#!/usr/bin/env node
// Forward paper record: the frozen champion, a few pre-registered challengers, and benchmarks, side by side.
//   npm run paper            -> book the latest trading day for every book, then set new weights (data up to today)
//   npm run paper -- --check -> verify the hash chain
//   npm run paper -- --live   -> intraday look: each book's result since the last close, from the latest prices.
//                                Writes nothing (the official record stays one entry per closed day).
//   npm run paper -- --retrain -> quarterly: retrain on all data to date and register the result as a new challenger
//   npm run paper -- --report -> judge every book's forward returns with Compass Verify (needs 60+ trading days)
// Runs automatically on GitHub after each US trading day (.github/workflows/paper.yml). Nothing is ever traded.
//
// Why challengers: the real holdout has been used once, so no new idea may be judged on it. Instead, each candidate
// improvement is registered HERE, before any forward data exists, and earns (or fails to earn) its place on days
// nobody has seen yet. The set is fixed when the record starts; every book counts as a trial when it is judged.
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchUniverse, fetchTiingo, hasTiingo, loadJson } from './_data.mjs';
import { trendPortfolio, etfCarry } from '../portfolio-trend.js';
import { fnv1a } from '../verify.js';

const FILE = join(ROOT, 'research/paper.json');
const universe = loadJson('research/universe.json', null);
const holdouts = loadJson('research/holdouts.json', { runs: [] });
const record = existsSync(FILE) ? loadJson('research/paper.json', null) : null;
const hashOf = (prev, e) => fnv1a(prev + JSON.stringify({ ...e, hash: undefined }));
const FINANCING = 0.05; // a year, on anything borrowed above 100% invested (aggressive book only)

if (process.argv.includes('--check')) {
  if (!record) { console.log('No paper record yet.'); process.exit(0); }
  let prev = record.genesis, ok = true;
  for (const e of record.entries) { if (hashOf(prev, e) !== e.hash) { ok = false; console.log(`Chain BROKEN at ${e.date}`); break; } prev = e.hash; }
  if (ok) console.log(`Chain intact: ${record.entries.length} entries since ${record.started}.`);
  process.exit(ok ? 0 : 1);
}

if (process.argv.includes('--report')) {
  if (!record || record.entries.length < 61) { console.log(`Compass Verify needs at least 60 forward trading days; the record has ${Math.max(0, (record?.entries.length ?? 1) - 1)}.`); process.exit(0); }
  const { verify } = await import('../verify.js');
  const E = record.entries.slice(1), trend = Object.values(record.books).filter((b) => b.kind === 'trend').length;
  console.log(`Forward record ${record.started} → ${E.at(-1).date} (${E.length} days). Each trend book is judged as one of ${trend} tries, against SPY.\n`);
  for (const [id, def] of Object.entries(record.books)) {
    if (id === 'spy') continue;
    const Eb = E.filter((e, i) => e.books[id] && (i > 0 ? E[i - 1].books[id] : record.entries[0].books[id])); // days this book was live
    if (Eb.length < 60) { console.log(`${id.padEnd(16)} needs 60 days (has ${Eb.length}; started ${def.since ?? record.started})`); continue; }
    const csv = ['date,strategy,benchmark', ...Eb.map((e) => `${e.date},${e.books[id].ret},${e.books.spy?.ret ?? 0}`)].join('\n');
    const rep = verify({ csv }, { name: def.label, trials: def.kind === 'trend' ? trend + (def.retrainTrials ?? 0) : 1, holdoutStart: Eb[0].date, live: true });
    const st = rep.stats || {};
    console.log(`${id.padEnd(16)} ${(rep.verdict?.label ?? 'n/a').padEnd(18)} score ${String(rep.score?.score ?? '-').padStart(3)}  Sharpe ${(st.reportedSharpe ?? 0).toFixed(2).padStart(5)}  total ${((Eb.at(-1).books[id]?.equity ?? 1) * 100 - 100).toFixed(1)}%`);
  }
  console.log('\nPast results do not predict future results. Paper only.');
  process.exit(0);
}

// Quarterly retrain: choose settings on ALL data up to today, freeze them, and register them as a NEW book that is
// judged only on days after today. Old books are never changed. Every candidate counts in research/trials.json.
if (process.argv.includes('--retrain')) {
  if (!record) { console.error('The paper record has not started yet; run `npm run paper` first.'); process.exit(2); }
  const { writeFileSync: w } = await import('node:fs');
  const quarter = (d) => `${d.slice(0, 4)}q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
  const { demo: dm, data: dd } = await fetchUniverse(universe.symbols, { log: () => {} });
  if (dm) { console.error('No real data. Retraining only uses real data.'); process.exit(2); }
  const S = Object.fromEntries(dd.filter((d) => d.bars.length > 900).map((d) => [d.symbol, d.bars]));
  const day = S[Object.keys(S)[0]].at(-1).t.slice(0, 10), id = `retrain-${quarter(day)}`;
  if (record.books[id]) { console.log(`${id} is already registered (since ${record.books[id].since}). Nothing to do.`); process.exit(0); }
  const { summarize } = await import('../portfolio-trend.js');
  const trials = loadJson('research/trials.json', { families: {}, log: [] });
  const cands = [];
  for (const volTarget of [0.08, 0.1, 0.12, 0.14]) for (const rebalance of [10, 21]) for (const xsTilt of [0, 0.5]) {
    const res = trendPortfolio(S, { volTarget, rebalance, xsTilt });
    const r = []; for (let t = res.start + 1; t < res.dates.length; t++) r.push(res.curve[t] / res.curve[t - 1] - 1);
    const m = summarize(r); cands.push({ opt: { volTarget, rebalance, xsTilt }, sharpe: m.sharpe });
    trials.families.retrain = (trials.families.retrain || 0) + 1;
    trials.log.push({ date: day, family: 'retrain', variant: `${id} vol ${volTarget} reb ${rebalance} xs ${xsTilt}`, window: `all data to ${day}`, sharpe: +m.sharpe.toFixed(4) });
  }
  const best = cands.sort((a, b) => b.sharpe - a.sharpe)[0];
  record.books[id] = { label: `Retrained ${quarter(day).toUpperCase()}: best of ${cands.length} on all data to ${day}`, kind: 'trend', opt: best.opt, since: day, retrainTrials: cands.length };
  w(FILE, JSON.stringify(record, null, 2)); w(join(ROOT, 'research/trials.json'), JSON.stringify(trials, null, 2));
  console.log(`Registered ${id}: vol ${Math.round(best.opt.volTarget * 100)}%, rebalance ${best.opt.rebalance}d, XS tilt ${best.opt.xsTilt} (in-sample Sharpe ${best.sharpe.toFixed(2)}, which is NOT evidence).`);
  console.log('It starts booking on the next run and is judged only on days after today, counting all candidates as tries.');
  process.exit(0);
}

const judged = holdouts.runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('Run `npm run portfolio` once first: the champion is the configuration it chose.'); process.exit(2); }
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };

/** Pre-registered books, fixed when the record starts (stored in the record itself). */
const BOOKS = {
  champion: { label: 'Champion (frozen holdout configuration)', kind: 'trend', opt: champ },
  'xs-tilt': { label: 'Challenger: + cross-sectional momentum tilt', kind: 'trend', opt: { ...champ, xsTilt: 0.5 } },
  'vol-12': { label: 'Challenger: 12% volatility target', kind: 'trend', opt: { ...champ, volTarget: 0.12 } },
  'slow-only': { label: 'Challenger: medium and slow signals only (short-horizon trend has weakened in recent studies)', kind: 'trend', opt: { ...champ, model: { exclude: ['EWMAC 8/', 'Breakout 20', 'Reversal'] } } },
  weekly: { label: 'Challenger: rebalance weekly instead of monthly', kind: 'trend', opt: { ...champ, rebalance: 5 } },
  'no-overlay': { label: 'Ablation: without the risk overlay', kind: 'trend', opt: { ...champ, riskOverlay: false } },
  aggressive: { label: 'Aggressive (up to 2× gross, financing charged)', kind: 'trend', opt: { ...champ, volTarget: judged.aggressiveVolTarget ?? 0.3, maxGross: 2, maxAsset: 0.6 } },
  '60-40': { label: 'Benchmark: 60% SPY / 40% IEF', kind: 'fixed', weights: { SPY: 0.6, IEF: 0.4 } },
  spy: { label: 'Benchmark: SPY', kind: 'fixed', weights: { SPY: 1 } },
};

const { demo, data } = await fetchUniverse(universe.symbols);
if (demo) { console.error('No real data (Alpaca keys missing). The paper record only uses real data.'); process.exit(2); }
// Never book a day on partial data: a missing asset would silently change every book's weights and returns.
if (data.length < universe.symbols.length) { console.error(`Only ${data.length} of ${universe.symbols.length} symbols loaded; not booking on partial data. It will retry on the next run.`); process.exit(2); }
// Never book a day that hasn't closed: before 16:15 New York time, today's bar is still forming, so it is dropped
// (the live look still uses it). Protects the record from delayed or manual runs during market hours.
const nyNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
const nyToday = `${nyNow.getFullYear()}-${String(nyNow.getMonth() + 1).padStart(2, '0')}-${String(nyNow.getDate()).padStart(2, '0')}`;
const sessionOpen = nyNow.getHours() * 60 + nyNow.getMinutes() < 16 * 60 + 15;
const LIVE = process.argv.includes('--live');
const closedOnly = (bars) => (!LIVE && sessionOpen && bars.at(-1)?.t.slice(0, 10) === nyToday ? bars.slice(0, -1) : bars);
const series = Object.fromEntries(data.filter((d) => d.bars.length > 900).map((d) => [d.symbol, closedOnly(d.bars)]));
// Cash fund for books that hold idle cash in T-bills. Not part of the universe or its all-symbols guard.
const cashBars = closedOnly((await fetchUniverse(['BIL'], { log: () => {} })).data.find((d) => d.symbol === 'BIL')?.bars ?? []);
const cashCloseOn = (day) => { const b = cashBars?.findLast((x) => x.t.slice(0, 10) <= day); return b?.c ?? null; };
// Prices are looked up again on each run and never stored: the Alpaca licence restricts redistribution.
const closeOn = (id, day) => { const b = series[id]?.findLast((x) => x.t.slice(0, 10) <= day); return b?.c ?? null; };
const today = series[Object.keys(series)[0]].at(-1).t.slice(0, 10);

const rec = record ?? { version: 'paper-2', started: today, genesis: fnv1a(`compass-paper:${today}:${judged.configId}`), champion: champ, books: BOOKS, entries: [] };
const last = rec.entries.at(-1);
// Live look (hourly during market hours on GitHub): result of each book's weights since the last booked close.
if (process.argv.includes('--live')) {
  if (!last) { console.log('The record has no booked day yet.'); process.exit(0); }
  const lastBar = series[Object.keys(series)[0]].at(-1).t;
  const rows = Object.entries(rec.books).filter(([id]) => last.books[id]).map(([id, def]) => {
    let r = 0;
    for (const [sym, w] of Object.entries(last.books[id].weights)) { const a = closeOn(sym, last.date), b = series[sym]?.at(-1)?.c; if (w && a && b) r += w * (b / a - 1); }
    return { id, label: def.label, today: r, total: last.books[id].equity * (1 + r) - 1 };
  });
  const pc = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(2)}%`;
  const md = [`### Live look · prices as of ${lastBar} · since the ${last.date} close`, '', '| Book | Since last close | Total since start |', '| --- | ---: | ---: |',
    ...rows.map((x) => `| ${x.id} | ${pc(x.today)} | ${pc(x.total)} |`), '', 'Not booked: the official record adds one entry per closed trading day. Paper only.'].join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) (await import('node:fs')).appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
  process.exit(0);
}

if (last && last.date >= today) { console.log(`Already up to date (${last.date}). Nothing added.`); process.exit(0); }
// Challengers registered after the record started. Each joins on the first run after it was added (its `since`
// date), is judged only on later days, and counts as a try like every other trend book.
const LATE_BOOKS = {
  kalman: { label: 'Challenger: + Kalman-filter trend signal (Benhamou 2016)', kind: 'trend', opt: { ...rec.champion ?? champ, model: { kalman: true } } },
  erc: { label: 'Challenger: equal-risk-contribution weights (Maillard, Roncalli & Teïletche 2010)', kind: 'trend', opt: { ...rec.champion ?? champ, weighting: 'erc' } },
  'es-overlay': { label: 'Challenger: + expected-shortfall risk overlay (Rockafellar & Uryasev 2000)', kind: 'trend', opt: { ...rec.champion ?? champ, esOverlay: true } },
  barbell: { label: 'Challenger: barbell horizons, fast and slow signals without the medium ones (Etienne et al. 2025)', kind: 'trend', opt: { ...rec.champion ?? champ, model: { exclude: ['EWMAC 16/64', 'EWMAC 32/128', 'Breakout 80', 'Momentum 126'] } } },
  'linear-trend': { label: 'Challenger: + linear-trend t-stat signal (Baltas & Kosowski 2013)', kind: 'trend', opt: { ...rec.champion ?? champ, model: { lintrend: true } } },
  'yang-zhang': { label: 'Challenger: Yang-Zhang range-based volatility (Yang & Zhang 2000)', kind: 'trend', opt: { ...rec.champion ?? champ, model: { volEstimator: 'yz' } } },
  regime: { label: 'Challenger: regime sizing, Sharpe-optimal exposure per momentum state (Zakamulin 2026; Goulding, Harvey & Mazzoleni 2023)', kind: 'trend', opt: { ...rec.champion ?? champ, regime: true } },
  'tbill-cash': { label: 'Champion with idle cash in T-bills (BIL) instead of 0%', kind: 'trend', cash: 'BIL', opt: { ...rec.champion ?? champ } },
  advanced: { label: 'Challenger: all three (Kalman + ERC + expected shortfall)', kind: 'trend', opt: { ...rec.champion ?? champ, weighting: 'erc', esOverlay: true, model: { kalman: true } } },
};
// Carry needs distributions, which only Tiingo provides: the book is registered only where TIINGO_API_KEY is set
// (locally, or as a GitHub secret). It is never run on made-up carry.
if (hasTiingo()) LATE_BOOKS.carry = { label: 'Challenger: carry filter, halve longs in income funds with negative carry (Koijen et al. 2018)', kind: 'trend', needsCarry: true, opt: { ...rec.champion ?? champ } };
for (const [id, def] of Object.entries(LATE_BOOKS)) if (!rec.books[id]) { rec.books[id] = { ...def, since: today }; console.log(`Registered new challenger ${id} (judged from the next trading day).`); }
const years = last ? (Date.parse(today) - Date.parse(last.date)) / (365.25 * 864e5) : 0;

let carryMap = null;
if (Object.values(rec.books).some((b) => b.needsCarry) && hasTiingo()) {
  const tg = (await fetchTiingo([...universe.symbols, 'BIL'], { log: () => {} })).data;
  const bil = tg.find((d) => d.symbol === 'BIL')?.bars;
  if (bil) carryMap = Object.fromEntries(tg.filter((d) => d.symbol !== 'BIL').map((d) => [d.symbol, etfCarry(d.bars, bil)]));
}
const books = {};
for (const [id, def] of Object.entries(rec.books)) {
  const prev = last?.books?.[id];
  let ret = 0;
  if (prev) {
    let gross = 0;
    for (const [sym, w] of Object.entries(prev.weights)) { const a = closeOn(sym, last.date), b = closeOn(sym, today); if (w && a && b) ret += w * (b / a - 1); gross += w; }
    if (gross > 1) ret -= (gross - 1) * FINANCING * years;
    else if (def.cash) { const a = cashCloseOn(last.date), b = cashCloseOn(today); if (a && b) ret += (1 - gross) * (b / a - 1); }
  }
  let weights;
  if (def.kind === 'fixed') weights = Object.fromEntries(Object.entries(def.weights).filter(([s]) => series[s]));
  else if (def.needsCarry && !carryMap) { weights = prev?.weights ?? {}; console.log(`${id}: no carry data this run (Tiingo unavailable); weights kept from the last run.`); }
  else weights = trendPortfolio(series, def.needsCarry ? { ...def.opt, carry: carryMap } : def.opt).weights.at(-1);
  weights = Object.fromEntries(Object.entries(weights).filter(([, w]) => w > 1e-6).map(([k, w]) => [k, +w.toFixed(4)]));
  books[id] = { ret: +ret.toFixed(6), equity: +((prev?.equity ?? 1) * (1 + ret)).toFixed(6), weights };
}
const entry = { date: today, books };
entry.hash = hashOf(last?.hash ?? rec.genesis, entry);
rec.entries.push(entry);
writeFileSync(FILE, JSON.stringify(rec, null, 2));

const pct = (x) => `${(x * 100).toFixed(2)}%`;
const n = rec.entries.length - 1;
console.log(`REAL DATA · paper record since ${rec.started} · ${n} period${n === 1 ? '' : 's'} booked · ${today}`);
for (const [id, b] of Object.entries(books)) console.log(`${id.padEnd(16)} ${last ? `today ${pct(b.ret).padStart(7)}  ` : ''}total ${pct(b.equity - 1).padStart(7)}`);
console.log(`Champion weights: ${Object.entries(books.champion.weights).sort((a, b) => b[1] - a[1]).map(([k, w]) => `${k} ${pct(w)}`).join(', ') || 'all cash'}`);
console.log('Paper only. Nothing was traded.');
