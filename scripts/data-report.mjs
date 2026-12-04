#!/usr/bin/env node
// Data report: how good is the data the algorithm runs on?
//   npm run data
// For each ETF in the fixed universe: first and last date, bars, quality issues (gaps, bad prints, stale runs,
// impossible OHLC) from dataquality.js. With a TIINGO_API_KEY it also cross-checks Alpaca's free-plan prices (IEX
// exchange only) against Tiingo's consolidated, dividend-adjusted closes on the dates they share, and shows how much
// longer the history could be. Nothing is written; prices are never saved.
import { fetchUniverse, fetchTiingo, hasTiingo, loadJson, STAMP } from './_data.mjs';
import { checkDailyBars } from '../dataquality.js';

const universe = loadJson('research/universe.json', null);
const { demo, data } = await fetchUniverse(universe.symbols, { log: () => {} });
if (!data.length) { console.error('No price data loaded, so there is nothing to report.'); process.exit(2); }
const tiingo = hasTiingo() ? (await fetchTiingo(universe.symbols, { log: () => {} })).data : [];
const T = Object.fromEntries(tiingo.map((d) => [d.symbol, d.bars]));
const day = (t) => String(t).slice(0, 10);
const pct = (x, d = 2) => `${(x * 100).toFixed(d)}%`;

console.log(`${STAMP(demo)} · ${data.length} of ${universe.symbols.length} ETFs returned by Alpaca${hasTiingo() ? ` · Tiingo cross-check on (${tiingo.length})` : ' · add TIINGO_API_KEY to .env for the cross-check and longer history'}\n`);
console.log(`${'ETF'.padEnd(6)}${'From'.padEnd(12)}${'To'.padEnd(12)}${'Bars'.padStart(6)}  ${'Quality'.padEnd(8)}${hasTiingo() ? `${'Tiingo from'.padEnd(13)}${'Ret. diff'.padStart(10)}${'Corr'.padStart(7)}` : ''}  Issues`);
let worst = [];
for (const sym of universe.symbols) {
  const d = data.find((x) => x.symbol === sym);
  if (!d) { console.log(`${sym.padEnd(6)}missing from Alpaca`); worst.push(`${sym}: missing`); continue; }
  const q = checkDailyBars(d.bars);
  let cross = '';
  const tb = T[sym];
  if (tb) {
    // Daily returns on shared dates: Alpaca (all-adjusted, IEX) vs Tiingo (consolidated, CRSP-adjusted).
    const tmap = new Map(tb.map((b) => [day(b.t), b.c])), a = [], b = [];
    for (let i = 1; i < d.bars.length; i++) {
      const d0 = day(d.bars[i - 1].t), d1 = day(d.bars[i].t);
      if (tmap.has(d0) && tmap.has(d1)) { a.push(d.bars[i].c / d.bars[i - 1].c - 1); b.push(tmap.get(d1) / tmap.get(d0) - 1); }
    }
    const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
    let sab = 0, saa = 0, sbb = 0, mad = 0;
    for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; mad += Math.abs(a[i] - b[i]); }
    const corr = sab / Math.sqrt(saa * sbb);
    cross = `${day(tb[0].t).padEnd(13)}${pct(mad / n, 3).padStart(10)}${corr.toFixed(3).padStart(7)}`;
    if (corr < 0.98) worst.push(`${sym}: Alpaca and Tiingo daily returns correlate only ${corr.toFixed(3)}`);
  } else if (hasTiingo()) cross = `${'–'.padEnd(13)}${''.padStart(17)}`;
  const issues = q.issues.map((i) => `${i.code}×${i.count}`).join(', ');
  if (q.severity !== 'ok') worst.push(`${sym}: ${q.issues.map((i) => i.message).join(' ')}`);
  console.log(`${sym.padEnd(6)}${day(d.bars[0].t).padEnd(12)}${day(d.bars.at(-1).t).padEnd(12)}${String(d.bars.length).padStart(6)}  ${q.severity.padEnd(8)}${cross}  ${issues || '–'}`);
}
if (hasTiingo() && tiingo.length) {
  const earliest = tiingo.map((x) => day(x.bars[0].t)).sort();
  const extra = tiingo.reduce((s, x) => s + Math.max(0, (Date.parse(day(data.find((y) => y.symbol === x.symbol)?.bars[0].t ?? x.bars[0].t)) - Date.parse(day(x.bars[0].t))) / (365.25 * 864e5)), 0);
  console.log(`\nTiingo adds about ${extra.toFixed(0)} ETF-years of history before Alpaca's (earliest ${earliest[0]}). Use it with \`npm run backcast\`.`);
}
console.log(worst.length ? `\nTo look at:\n- ${worst.join('\n- ')}` : '\nNo data problems found.');
console.log('Nothing was saved. Prices stay in memory only.');
