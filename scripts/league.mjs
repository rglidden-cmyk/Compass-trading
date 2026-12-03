#!/usr/bin/env node
// Quant League from the command line.
//   npm run league                                   -> quantEnsemble vs 10 playbooks on the research universe
//   npm run league -- AAPL MSFT --challenger quantEnsemble31 --cost 10
//   npm run league -- --challenger quantEnsemble31 --params '{"floor":0.3}'
// Real prices when ALPACA_KEY_ID / ALPACA_SECRET_KEY are in .env; otherwise demo data (plumbing check only).
import { fetchUniverse, loadJson, STAMP } from './_data.mjs';
import { runLeague, formatLeague } from '../league.js';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const valued = new Set(['--challenger', '--holdout', '--cost', '--params']);
const syms = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1])).map((s) => s.toUpperCase());
const universe = loadJson('research/universe.json', null);
const symbols = syms.length ? syms : universe?.symbols?.length ? universe.symbols : ['SPY', 'QQQ', 'IWM', 'EFA', 'EEM', 'TLT', 'GLD', 'XLE', 'XLF', 'XLK'];
let params;
try { params = flag('params') ? JSON.parse(flag('params')) : undefined; } catch { console.error('--params must be JSON'); process.exit(2); }

const { demo, data } = await fetchUniverse(symbols);
const L = runLeague(data, { challenger: flag('challenger'), params, holdout: flag('holdout') ? Number(flag('holdout')) : undefined, costBps: flag('cost') ? Number(flag('cost')) : undefined });
if (args.includes('--json')) console.log(JSON.stringify({ stamp: STAMP(demo), demo, ...L }, null, 2));
else console.log(`\n${STAMP(demo)}\n${formatLeague(L, { demo })}\n`);
process.exit(L.ok ? 0 : 1);
