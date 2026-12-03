#!/usr/bin/env node
// Quant League from the command line.
//   npm run league                       -> quantEnsemble vs 10 playbooks on 10 liquid ETFs
//   npm run league -- AAPL MSFT --challenger superAdaptive --json
// Real prices when ALPACA_KEY_ID / ALPACA_SECRET_KEY are set; otherwise demo data (plumbing check only).
import { getBars } from '../api/market.js';
import { runLeague, formatLeague } from '../league.js';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const flagVals = new Set(['--challenger', '--holdout', '--cost'].flatMap((f) => [args[args.indexOf(f) + 1]]));
const syms = args.filter((a) => !a.startsWith('--') && !flagVals.has(a)).map((s) => s.toUpperCase());
const symbols = syms.length ? syms : ['SPY', 'QQQ', 'IWM', 'EFA', 'EEM', 'TLT', 'GLD', 'XLE', 'XLF', 'XLK'];

let demo = false;
const data = [];
for (const symbol of symbols) {
  try { const r = await getBars(symbol, 'MAX'); demo ||= !!r.demo; data.push({ symbol, bars: r.bars }); } catch (e) { console.error(`${symbol}: ${e.message}`); }
}
const L = runLeague(data, { challenger: flag('challenger'), holdout: flag('holdout') ? Number(flag('holdout')) : undefined, costBps: flag('cost') ? Number(flag('cost')) : undefined });
if (args.includes('--json')) console.log(JSON.stringify({ demo, ...L }, null, 2));
else console.log(`\n${formatLeague(L, { demo })}\n`);
process.exit(L.ok ? 0 : 1);
