#!/usr/bin/env node
// Forward paper record of the trend portfolio. Run it once a day or so after the market closes:
//   npm run paper
// Each run (1) books the return of the weights set last time, using today's closes, and (2) sets new weights from
// data up to today only. Entries form a hash chain, so the record can't be edited without `npm run paper -- --check`
// noticing. Nothing is ever traded: this is paper only. Runs with no new trading day add nothing.
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fetchUniverse, loadJson } from './_data.mjs';
import { trendPortfolio } from '../portfolio-trend.js';
import { fnv1a } from '../verify.js';

const FILE = join(ROOT, 'research/paper.json');
const universe = loadJson('research/universe.json', null);
const holdouts = loadJson('research/holdouts.json', { runs: [] });
const book = existsSync(FILE) ? loadJson('research/paper.json', null) : null;
const hashOf = (prev, e) => fnv1a(prev + JSON.stringify({ ...e, hash: undefined }));

if (process.argv.includes('--check')) {
  if (!book) { console.log('No paper record yet.'); process.exit(0); }
  let prev = book.genesis, ok = true;
  for (const e of book.entries) { if (hashOf(prev, e) !== e.hash) { ok = false; console.log(`Chain BROKEN at ${e.date}`); break; } prev = e.hash; }
  if (ok) console.log(`Chain intact: ${book.entries.length} entries since ${book.started}.`);
  process.exit(ok ? 0 : 1);
}

// The configuration is frozen at the one chosen on training data and judged on the holdout. It is not re-tuned.
const judged = holdouts.runs.find((r) => r.type === 'portfolio' && !r.forced);
if (!judged) { console.error('Run `npm run portfolio` once first: the paper record follows the configuration it chose.'); process.exit(2); }
const config = book?.config ?? { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0, configId: judged.configId };

const { demo, data } = await fetchUniverse(universe.symbols);
if (demo) { console.error('No real data (Alpaca keys missing in .env). The paper record only uses real data.'); process.exit(2); }
const series = Object.fromEntries(data.filter((d) => d.bars.length > 900).map((d) => [d.symbol, d.bars]));
const res = trendPortfolio(series, { volTarget: config.volTarget, xsTilt: config.xsTilt });
const T = res.dates.length - 1, today = res.dates[T].slice(0, 10);
// Prices are looked up again from the data provider on each run and never stored: the Alpaca licence restricts
// redistribution, and this file is public. Only weights, returns and equity are recorded.
const closeOn = (id, day) => { const b = series[id]?.findLast((x) => x.t.slice(0, 10) <= day); return b?.c ?? null; };

const next = book ?? { version: 'paper-1', started: today, genesis: fnv1a(`compass-paper:${today}:${config.configId}`), config, entries: [] };
const last = next.entries.at(-1);
if (last && last.date >= today) { console.log(`Already up to date (${last.date}). Nothing added.`); process.exit(0); }

// Book the return of the previous weights from the previous closes to today's closes.
let ret = 0;
if (last) for (const [id, w] of Object.entries(last.weights)) { const a = closeOn(id, last.date), b = closeOn(id, today); if (w && a && b) ret += w * (b / a - 1); }
const equity = (last?.equity ?? 1) * (1 + ret);
const weights = Object.fromEntries(Object.entries(res.weights[T]).filter(([, w]) => w > 1e-6).map(([k, w]) => [k, +w.toFixed(4)]));
const entry = { date: today, ret: +ret.toFixed(6), equity: +equity.toFixed(6), weights };
entry.hash = hashOf(last?.hash ?? next.genesis, entry);
next.entries.push(entry);
writeFileSync(FILE, JSON.stringify(next, null, 2));

const pct = (x) => `${(x * 100).toFixed(2)}%`;
const days = next.entries.length - 1;
console.log(`REAL DATA · paper record since ${next.started} · ${days} period${days === 1 ? '' : 's'} booked`);
console.log(`Today ${today}: ${last ? `return ${pct(ret)}, ` : ''}equity ${equity.toFixed(4)} (started at 1.0000)`);
console.log(`New weights: ${Object.entries(weights).sort((a, b) => b[1] - a[1]).map(([k, w]) => `${k} ${pct(w)}`).join(', ') || 'all cash'}`);
console.log('Paper only. Nothing was traded. Commit research/paper.json to keep the dated record.');
