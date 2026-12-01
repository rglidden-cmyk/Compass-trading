#!/usr/bin/env node
// Compass evidence report from the command line.
//
//   node scripts/evidence.mjs returns.csv [--trials 20] [--holdout 2023-01-01] [--json]
//   npm run evidence -- returns.csv --trials 20 --holdout 2023-01-01
//
// returns.csv: a date column, then your strategy's daily returns (decimals, a "%" column, or an equity curve),
// optionally a "benchmark" column (e.g. SPY daily returns) and any other variants you tried.
// From pandas:  df[['strategy', 'benchmark']].to_csv('returns.csv', index_label='date')
// Exit code: 0 report printed, 1 bad input, 2 usage.
import { readFile } from 'node:fs/promises';
import { parseReturnsCsv, evidenceReport, formatReport } from '../validate.js';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const file = args.find((a, i) => !a.startsWith('--') && !['--trials', '--holdout'].includes(args[i - 1]));
if (!file || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node scripts/evidence.mjs returns.csv [--trials N] [--holdout YYYY-MM-DD] [--json]\n\n'
    + '  --trials   how many versions of the strategy you tried in total (default 1; be honest, it drives the Deflated Sharpe)\n'
    + '  --holdout  first date you did NOT look at or tune on (without it the last 30% is used and "Robust" is not allowed)\n'
    + '  --json     machine-readable output');
  process.exit(file ? 0 : 2);
}
try {
  const parsed = parseReturnsCsv(await readFile(file, 'utf8'));
  const rep = evidenceReport(parsed, { trials: flag('trials'), holdoutStart: flag('holdout') });
  if (args.includes('--json')) {
    const { curve, ...rest } = rep; // curves are large; leave them out of the JSON
    console.log(JSON.stringify(rest, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v), 2));
  } else {
    console.log(formatReport(rep));
  }
  process.exit(rep.ok ? 0 : 1);
} catch (e) {
  console.error(`Could not read ${file}: ${e.message}`);
  process.exit(1);
}
