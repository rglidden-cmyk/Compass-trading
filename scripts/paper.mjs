#!/usr/bin/env node
// Forward paper record: the frozen champion, a few pre-registered challengers, and benchmarks, side by side.
//   npm run paper            -> book the latest trading day for every book, then set new weights (data up to today)
//   npm run paper -- --check -> verify the hash chain
//   npm run paper -- --live   -> intraday look: each book's result since the last close, from the latest prices.
//                                Writes nothing (the official record stays one entry per closed day).
//   npm run paper -- --retrain -> quarterly: retrain on all data to date and register the result as a new challenger
//   npm run paper -- --report -> judge every book's forward returns with Compass Verify (needs 60+ trading days)
//   npm run paper -- --promote -> the yearly promotion review (promotion.js): may a challenger replace the champion?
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
import { earlyBooks, lateBooks } from './_books.mjs';
import { bookDay, bookedDays, isGap, latestDay, PAPER_ACCOUNTING } from '../paper-book.js';

const FILE = join(ROOT, 'research/paper.json');
const universe = loadJson('research/universe.json', null);
const holdouts = loadJson('research/holdouts.json', { runs: [] });
const record = existsSync(FILE) ? loadJson('research/paper.json', null) : null;
const hashOf = (prev, e) => fnv1a(prev + JSON.stringify({ ...e, hash: undefined }));
const FINANCING = PAPER_ACCOUNTING.financing; // a year, on anything borrowed above 100% invested (aggressive book only)

if (process.argv.includes('--check')) {
  if (!record) { console.log('No paper record yet.'); process.exit(0); }
  let prev = record.genesis, ok = true;
  for (const e of record.entries) { if (hashOf(prev, e) !== e.hash) { ok = false; console.log(`Chain BROKEN at ${e.date}`); break; } prev = e.hash; }
  if (ok) console.log(`Chain intact: ${record.entries.length} entries since ${record.started}.`);
  // Health checks (health.js, rule declared 2026-12-09): they describe the champion's record and never fail the run.
  const { healthCheck } = await import('../health.js');
  const h = healthCheck(record);
  console.log(`\nChampion health (${h.rule}, ${h.days} booked return day${h.days === 1 ? '' : 's'}):`);
  for (const c of h.checks) console.log(`  ${c.title.padEnd(20)} ${c.status.padEnd(30)} ${c.text}`);
  process.exit(ok ? 0 : 1);
}

if (process.argv.includes('--report')) {
  const booked = bookedDays(record?.entries);
  if (booked < 60) { console.log(`Compass Verify needs at least 60 forward trading days; the record has ${booked}.`); process.exit(0); }
  const { verify } = await import('../verify.js');
  const E = record.entries.slice(1), trend = Object.values(record.books).filter((b) => b.kind === 'trend').length;
  console.log(`Forward record ${record.started} → ${E.at(-1).date} (${booked} days). Each trend book is judged as one of ${trend} tries, against SPY.\n`);
  for (const [id, def] of Object.entries(record.books)) {
    if (id === 'spy') continue;
    const Eb = E.filter((e, i) => e.books[id] && (i > 0 ? E[i - 1].books[id] : record.entries[0].books[id]) && !isGap(e)); // days this book was live, without entries that cover several
    if (Eb.length < 60) { console.log(`${id.padEnd(16)} needs 60 days (has ${Eb.length}; started ${def.since ?? record.started})`); continue; }
    const csv = ['date,strategy,benchmark', ...Eb.map((e) => `${e.date},${e.books[id].ret},${e.books.spy?.ret ?? 0}`)].join('\n');
    const rep = verify({ csv }, { name: def.label, trials: def.kind === 'trend' ? trend + (def.retrainTrials ?? 0) : 1, holdoutStart: Eb[0].date, live: true });
    const st = rep.stats || {};
    console.log(`${id.padEnd(16)} ${(rep.verdict?.label ?? 'n/a').padEnd(18)} score ${String(rep.score?.score ?? '-').padStart(3)}  Sharpe ${(st.reportedSharpe ?? 0).toFixed(2).padStart(5)}  total ${((Eb.at(-1).books[id]?.equity ?? 1) * 100 - 100).toFixed(1)}%`);
  }
  console.log('\nPast results do not predict future results. Paper only.');
  process.exit(0);
}

// Promotion review (rule declared 2026-12-07 in promotion.js and docs/RESEARCH_PROTOCOL.md): once a trading year, may
// a challenger replace the champion? Writes nothing and changes nothing; a person decides and records the decision.
if (process.argv.includes('--promote')) {
  const { promotionReview, reviewCut, yardstick, PROMOTION_RULE: rule } = await import('../promotion.js');
  if (!record) { console.log('No paper record yet.'); process.exit(0); }
  const { at, entries: E } = reviewCut(record, rule);
  // Compass Verify verdicts on each candidate's own forward days, using only the days this review may see.
  const verdicts = {};
  if (at.review) {
    const { verify } = await import('../verify.js');
    const trend = Object.values(record.books).filter((b) => b.kind === 'trend').length;
    for (const [id, def] of Object.entries(record.books)) {
      if (!yardstick(id, record.books)) continue;
      const Eb = E.filter((e, i) => i > 0 && e.books[id] && E[i - 1].books[id] && !isGap(e));
      if (Eb.length < 60) continue;
      const csv = ['date,strategy,benchmark', ...Eb.map((e) => `${e.date},${e.books[id].ret},${e.books.spy?.ret ?? 0}`)].join('\n');
      const rep = verify({ csv }, { name: def.label, trials: trend + (def.retrainTrials ?? 0), holdoutStart: Eb[0].date, live: true });
      if (rep.ok) verdicts[id] = rep.verdict.label;
    }
  }
  const out = promotionReview(record, { verdicts, rule });
  const pc = (x) => `${(x * 100).toFixed(1)}%`;
  console.log(`Promotion review (${out.rule}) · record ${record.started}, ${out.days} booked days`);
  if (!out.review) { console.log(out.reason); process.exit(0); }
  console.log(`Review ${out.review} uses the first ${out.review * rule.reviewEvery} days (to ${out.cutDate}) at α ${out.alpha.toFixed(4)}; the next is due at ${out.nextAt} days.\n`);
  console.log(`${'Book'.padEnd(16)}${'Days'.padStart(6)}${'Sharpe'.padStart(8)}${'Champ'.padStart(7)}${'Worst DD'.padStart(10)}${'Champ DD'.padStart(10)}${'Holm p'.padStart(8)}  Result`);
  for (const r of out.rows) console.log(`${r.id.padEnd(16)}${String(r.days).padStart(6)}${r.sharpe.toFixed(2).padStart(8)}${r.champSharpe.toFixed(2).padStart(7)}${pc(r.maxDD).padStart(10)}${pc(r.champMaxDD).padStart(10)}${(r.tested ? r.pHolm.toFixed(3) : '–').padStart(8)}  ${r.why}`);
  for (const r of out.rows) if (r.against !== 'champion') console.log(`${r.id} earns interest on idle cash, so its "Champ" columns show ${r.against}: the champion with the same interest.`);
  console.log(`\n${out.reason}`);
  console.log('Nothing was changed. Promoting means freezing the new champion\'s settings in git; the old champion keeps running as a book.');
  process.exit(0);
}

// A run that cannot get its data must say whether running it again could help. Rejected keys never fix themselves.
function cannotLoad(errors, got, todo) {
  const since = record?.entries.at(-1)?.date;
  const rejected = errors.some((e) => /\bAlpaca (401|403)\b/.test(e.message));
  const why = rejected
    ? `Alpaca rejected the keys, so nothing was ${todo}${since ? ` (nothing booked since ${since})` : ''}. Retrying will not help: replace ALPACA_KEY_ID and ALPACA_SECRET_KEY in .env, or in the repository's Actions secrets.`
    : `Only ${got} of ${universe.symbols.length} symbols loaded; nothing was ${todo} on partial data. It will retry on the next run.`;
  // The nightly run already failed over the keys; the live look and the retries say so without failing again.
  if (rejected && process.env.GITHUB_ACTIONS === 'true' && (process.env.PAPER_RETRY || process.argv.includes('--live'))) { console.log(`::notice title=Paper record stuck::${why}`); process.exit(0); }
  console.error(process.env.GITHUB_ACTIONS === 'true' ? `::error title=Paper record ${rejected ? 'stuck' : 'not updated'}::${why}` : why);
  process.exit(2);
}

// Every fund must have a price for the same latest day; a fund that stops early would be booked at 0% for good.
const symbolsOf = universe.symbols.map((s) => (typeof s === 'string' ? s : s.symbol));
function sameDay(series, todo) {
  const { day, late } = latestDay(series, symbolsOf);
  if (!late.length) return day;
  const why = `${late.length} of ${symbolsOf.length} funds have no price for ${day} (${late.slice(0, 5).map((x) => `${x.symbol}: ${x.last ? `last ${x.last}` : 'too little history'}`).join(', ')}${late.length > 5 ? ', …' : ''}); nothing was ${todo} on partial data. It will retry on the next run.`;
  console.error(process.env.GITHUB_ACTIONS === 'true' ? `::error title=Paper record not updated::${why}` : why);
  process.exit(2);
}

// Never book a day that hasn't closed: before 16:15 New York time, today's bar is still forming, so it is dropped
// (the live look still uses it). The retrain drops it too. Protects the record from delayed or manual runs during market hours.
const nyNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
const nyToday = `${nyNow.getFullYear()}-${String(nyNow.getMonth() + 1).padStart(2, '0')}-${String(nyNow.getDate()).padStart(2, '0')}`;
const sessionOpen = nyNow.getHours() * 60 + nyNow.getMinutes() < 16 * 60 + 15;
const LIVE = process.argv.includes('--live');
const closedOnly = (bars) => (!LIVE && sessionOpen && bars.at(-1)?.t.slice(0, 10) === nyToday ? bars.slice(0, -1) : bars);

// Quarterly retrain: choose settings on ALL data up to today, freeze them, and register them as a NEW book that is
// judged only on days after today. Old books are never changed. Every candidate counts in research/trials.json.
if (process.argv.includes('--retrain')) {
  if (!record) { console.error('The paper record has not started yet; run `npm run paper` first.'); process.exit(2); }
  const { writeFileSync: w } = await import('node:fs');
  const quarter = (d) => `${d.slice(0, 4)}q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
  const from = record.dataFrom ?? new Date(Date.parse(record.started) - 3650 * 864e5).toISOString().slice(0, 10);
  const { demo: dm, data: dd, errors: de } = await fetchUniverse(universe.symbols, { since: from, log: () => {} });
  if (dm) { console.error('No real data. Retraining only uses real data.'); process.exit(2); }
  // A retrain registers a book and counts its tries for good, so never on part of the universe.
  if (dd.length < universe.symbols.length) cannotLoad(de, dd.length, 'retrained');
  const S = Object.fromEntries(dd.filter((d) => d.bars.length > 900).map((d) => [d.symbol, closedOnly(d.bars)]));
  const day = sameDay(S, 'retrained'), id = `retrain-${quarter(day)}`;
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
const BOOKS = earlyBooks(champ, judged);

// Price history always starts on the same date: the start of the ten-year window the record's first day used. The
// market API's rolling ten-year window would start sliding forward once Alpaca's history is longer than that (from
// about late 2028), moving every book's rebalance days. Stored in the record, so it never changes afterwards.
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const DATA_FROM = record?.dataFrom ?? isoDay(Date.parse(record?.started ?? isoDay(Date.now())) - 3650 * 864e5);
const { demo, data, errors } = await fetchUniverse(universe.symbols, { since: DATA_FROM });
if (demo) { console.error('No real data (Alpaca keys missing). The paper record only uses real data.'); process.exit(2); }
// Never book a day on partial data: a missing asset would silently change every book's weights and returns.
if (data.length < universe.symbols.length) cannotLoad(errors, data.length, 'booked');
const series = Object.fromEntries(data.filter((d) => d.bars.length > 900).map((d) => [d.symbol, closedOnly(d.bars)]));
// Cash fund for books that hold idle cash in T-bills. Not part of the universe or its all-symbols guard.
const cashBars = closedOnly((await fetchUniverse(['BIL'], { since: DATA_FROM, log: () => {} })).data.find((d) => d.symbol === 'BIL')?.bars ?? []);
const cashCloseOn = (day) => { const b = cashBars?.findLast((x) => x.t.slice(0, 10) <= day); return b?.c ?? null; };
// Prices are looked up again on each run and never stored: the Alpaca licence restricts redistribution.
const closeOn = (id, day) => { const b = series[id]?.findLast((x) => x.t.slice(0, 10) <= day); return b?.c ?? null; };
// The live look writes nothing, so it may show a fund that has not traded yet today; a booked day may not.
const today = LIVE ? series[Object.keys(series)[0]].at(-1).t.slice(0, 10) : sameDay(series, 'booked');

const rec = record ?? { version: 'paper-2', started: today, genesis: fnv1a(`compass-paper:${today}:${judged.configId}`), champion: champ, books: BOOKS, entries: [] };
rec.dataFrom ??= DATA_FROM;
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
// Same rule for the T-bill fund once a book holds it: without today's price its cash would be booked at 0% for good.
if (Object.entries(rec.books).some(([id, def]) => def.cash && last?.books?.[id]) && cashBars.at(-1)?.t.slice(0, 10) !== today) {
  console.error(`No price for the T-bill fund BIL on ${today}; not booking on partial data. It will retry on the next run.`);
  process.exit(2);
}
// One entry covers everything since the last booked close, however long that was; say so when days were missed.
const covered = last ? series[Object.keys(series)[0]].filter((b) => b.t.slice(0, 10) > last.date).length : 0;
if (covered > 1) console.log(`Note: this entry covers ${covered} trading days (${last.date} to ${today}). Earlier days were not booked; the last weights were held over the whole gap. It counts in totals and falls, but not as a daily return.`);
// Challengers registered after the record started. Each joins on the first run after it was added (its `since`
// date), is judged only on later days, and counts as a try like every other trend book.
const LATE_BOOKS = lateBooks(rec.champion ?? champ, { withCarry: hasTiingo() });
// Carry needs distributions, which only Tiingo provides: the book is registered only where TIINGO_API_KEY is set
// (locally, or as a GitHub secret). It is never run on made-up carry.
for (const [id, def] of Object.entries(LATE_BOOKS)) if (!rec.books[id]) { rec.books[id] = { ...def, since: today }; console.log(`Registered new challenger ${id} (judged from the next trading day).`); }
const years = last ? (Date.parse(today) - Date.parse(last.date)) / (365.25 * 864e5) : 0;

let carryMap = null;
if (Object.values(rec.books).some((b) => b.needsCarry) && hasTiingo()) {
  const tg = (await fetchTiingo([...universe.symbols, 'BIL'], { log: () => {} })).data;
  const bil = tg.find((d) => d.symbol === 'BIL')?.bars;
  // All or nothing: a fund without dividend data would quietly lose its filter and change the book's weights.
  if (bil && symbolsOf.every((id) => tg.some((d) => d.symbol === id))) carryMap = Object.fromEntries(tg.filter((d) => d.symbol !== 'BIL').map((d) => [d.symbol, etfCarry(d.bars, bil)]));
}
// Booking follows paper-book.js: yesterday's holdings earn today's price changes, and moving to today's weights pays
// the backtest's trading costs (5 bps of each traded amount unless the book sets its own).
const change = (a, b) => (a && b ? b / a - 1 : null);
if (last) rec.costsFrom ??= today;
const books = {};
for (const [id, def] of Object.entries(rec.books)) {
  const prev = last?.books?.[id];
  let weights;
  if (def.kind === 'fixed') weights = Object.fromEntries(Object.entries(def.weights).filter(([s]) => series[s]));
  else if (def.needsCarry && !carryMap) { weights = prev?.weights ?? {}; console.log(`${id}: no carry data this run (Tiingo unavailable or incomplete); weights kept from the last run.`); }
  else weights = trendPortfolio(series, def.needsCarry ? { ...def.opt, carry: carryMap } : def.opt).weights.at(-1);
  weights = Object.fromEntries(Object.entries(weights).filter(([, w]) => w > 1e-6).map(([k, w]) => [k, +w.toFixed(4)]));
  books[id] = bookDay(prev, weights, {
    move: (sym) => change(closeOn(sym, last.date), closeOn(sym, today)),
    cashMove: def.cash && last ? change(cashCloseOn(last.date), cashCloseOn(today)) : null,
    years, financing: FINANCING, costBps: def.opt?.costBps ?? PAPER_ACCOUNTING.costBps,
  });
}
const entry = { date: today, ...(covered > 1 ? { days: covered } : {}), books };
entry.hash = hashOf(last?.hash ?? rec.genesis, entry);
rec.entries.push(entry);
writeFileSync(FILE, JSON.stringify(rec, null, 2));

const pct = (x) => `${(x * 100).toFixed(2)}%`;
const n = rec.entries.length - 1;
console.log(`REAL DATA · paper record since ${rec.started} · ${n} period${n === 1 ? '' : 's'} booked · ${today}`);
for (const [id, b] of Object.entries(books)) console.log(`${id.padEnd(16)} ${last ? `today ${pct(b.ret).padStart(7)}  ` : ''}total ${pct(b.equity - 1).padStart(7)}`);
console.log(`Champion weights: ${Object.entries(books.champion.weights).sort((a, b) => b[1] - a[1]).map(([k, w]) => `${k} ${pct(w)}`).join(', ') || 'all cash'}`);
console.log('Paper only. Nothing was traded.');
